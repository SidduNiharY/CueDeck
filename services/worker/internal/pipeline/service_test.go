package pipeline

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"testing"

	"github.com/cuedeck/worker/internal/extractors"
	"github.com/cuedeck/worker/internal/media"
	"github.com/cuedeck/worker/internal/model"
	"github.com/cuedeck/worker/internal/queue"
	"github.com/cuedeck/worker/internal/telemetry"
	"go.opentelemetry.io/otel/trace/noop"
)

type fakeStore struct {
	item       *model.MediaItem
	lastMeta   *model.MetadataUpdate
	lastCover  *model.CoverUpdate
	failedMsg  string
	syncEvents []string
}

func (f *fakeStore) Ping(context.Context) error { return nil }
func (f *fakeStore) Close()                     {}
func (f *fakeStore) GetMediaItem(context.Context, string) (*model.MediaItem, error) {
	return f.item, nil
}
func (f *fakeStore) UpdateMetadata(_ context.Context, _ string, upd model.MetadataUpdate) error {
	f.lastMeta = &upd
	return nil
}
func (f *fakeStore) UpdateCover(_ context.Context, _ string, upd model.CoverUpdate) error {
	f.lastCover = &upd
	return nil
}
func (f *fakeStore) MarkFailed(_ context.Context, _ string, msg string) error {
	f.failedMsg = msg
	return nil
}
func (f *fakeStore) GetHighlightsByItem(context.Context, string) ([]model.Highlight, error) {
	return nil, nil
}
func (f *fakeStore) InsertSyncEvent(_ context.Context, _, _, _, action string, _ map[string]any) error {
	f.syncEvents = append(f.syncEvents, action)
	return nil
}

type fakeObject struct{ keys []string }

func (f *fakeObject) Ping(context.Context) error { return nil }
func (f *fakeObject) Bucket() string             { return "cuedeck-media" }
func (f *fakeObject) PutObject(_ context.Context, key string, _ []byte, _ string) error {
	f.keys = append(f.keys, key)
	return nil
}

type fakeSearch struct{ mediaIndexed, transcriptIndexed int }

func (f *fakeSearch) Ping(context.Context) error          { return nil }
func (f *fakeSearch) EnsureIndexes(context.Context) error { return nil }
func (f *fakeSearch) IndexMediaItem(context.Context, *model.MediaItem) error {
	f.mediaIndexed++
	return nil
}
func (f *fakeSearch) IndexTranscript(context.Context, *model.MediaItem) error {
	f.transcriptIndexed++
	return nil
}
func (f *fakeSearch) IndexHighlights(context.Context, *model.MediaItem, []model.Highlight) error {
	return nil
}

type fakeEvents struct{ published, failed int }

func (f *fakeEvents) Ping(context.Context) error { return nil }
func (f *fakeEvents) Close() error               { return nil }
func (f *fakeEvents) PublishItemEnriched(context.Context, string, string, map[string]any) error {
	f.published++
	return nil
}
func (f *fakeEvents) PublishItemIngestFailed(context.Context, string, string, map[string]any) error {
	f.failed++
	return nil
}

type fakePublisher struct{ routed []string }

func (f *fakePublisher) Publish(_ context.Context, rk string, _ model.IngestJob) error {
	f.routed = append(f.routed, rk)
	return nil
}

type fakeExtractor struct{ res *extractors.Result }

func (f *fakeExtractor) Extract(context.Context, model.IngestJob) (*extractors.Result, error) {
	return f.res, nil
}

type fakeMediaProc struct{ err error }

func (f *fakeMediaProc) DownloadAndProcess(context.Context, string) (*media.ProcessedImage, error) {
	if f.err != nil {
		return nil, f.err
	}
	return &media.ProcessedImage{
		Data:        []byte("img"),
		ContentType: "image/jpeg",
		Extension:   ".jpg",
		Blurhash:    "LEHV6nWB2yk8pyo0adR*.7kCMdnj",
	}, nil
}

func TestPipelineMetadataCoverSearchFlow(t *testing.T) {
	dur := 300
	store := &fakeStore{
		item: &model.MediaItem{
			ID:              "i-1",
			UserID:          "u-1",
			SourceType:      model.SourceYouTube,
			Title:           "Go Workers",
			CanonicalURL:    "https://www.youtube.com/watch?v=abcdefghijk",
			DurationSeconds: &dur,
			IngestStatus:    model.IngestReady,
			Transcript:      []model.TranscriptSegment{{StartSec: 0, EndSec: 5, Text: "Hello"}},
		},
	}
	obj := &fakeObject{}
	srch := &fakeSearch{}
	ev := &fakeEvents{}
	pub := &fakePublisher{}
	ext := &fakeExtractor{res: &extractors.Result{
		SourceType:      model.SourceYouTube,
		CanonicalURL:    "https://www.youtube.com/watch?v=abcdefghijk",
		Title:           "Go Workers",
		DurationSeconds: &dur,
		Partial:         true,
		PartialReason:   "transcripts disabled",
	}}
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	svc := NewService(store, obj, srch, ev, pub, ext, &fakeMediaProc{err: errors.New("404")}, telemetry.NewMetrics(), noop.NewTracerProvider().Tracer("test"), logger)

	job := model.IngestJob{JobID: "j-1", ItemID: "i-1", UserID: "u-1", URL: "https://www.youtube.com/watch?v=abcdefghijk", SourceType: model.SourceYouTube}

	if err := svc.Handle(context.Background(), queue.QueueMetadata, job); err != nil {
		t.Fatalf("metadata failed: %v", err)
	}
	if store.lastMeta == nil || store.lastMeta.IngestStatus != model.IngestPartial {
		t.Fatalf("expected partial status persisted, got %+v", store.lastMeta)
	}
	if len(pub.routed) != 2 || pub.routed[0] != queue.QueueCover || pub.routed[1] != queue.QueueSearch {
		t.Fatalf("expected cover + search enqueued, got %+v", pub.routed)
	}

	if err := svc.Handle(context.Background(), queue.QueueCover, job); err != nil {
		t.Fatalf("cover failed: %v", err)
	}
	if store.lastCover == nil || store.lastCover.CoverImageKey != "covers/u-1/i-1_fallback.svg" {
		t.Fatalf("expected deterministic SVG fallback cover, got %+v", store.lastCover)
	}
	if ev.published != 1 || len(store.syncEvents) != 1 || store.syncEvents[0] != "enriched" {
		t.Fatalf("expected item.enriched event + sync_events row, got events=%d sync=%+v", ev.published, store.syncEvents)
	}

	if err := svc.Handle(context.Background(), queue.QueueSearch, job); err != nil {
		t.Fatalf("search failed: %v", err)
	}
	if srch.mediaIndexed != 1 || srch.transcriptIndexed != 1 {
		t.Fatalf("expected both media_items and transcripts indexed, got %+v", srch)
	}

	svc.RecordPermanentFailure(context.Background(), queue.QueueMetadata, job, errors.New("boom"))
	if store.failedMsg == "" || ev.failed != 1 {
		t.Fatalf("expected MarkFailed + item.ingest_failed event, got failedMsg=%q failedEvents=%d", store.failedMsg, ev.failed)
	}
}
