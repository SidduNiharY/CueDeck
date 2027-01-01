package pipeline

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/cuedeck/worker/internal/db"
	"github.com/cuedeck/worker/internal/events"
	"github.com/cuedeck/worker/internal/extractors"
	"github.com/cuedeck/worker/internal/media"
	"github.com/cuedeck/worker/internal/model"
	"github.com/cuedeck/worker/internal/queue"
	"github.com/cuedeck/worker/internal/search"
	"github.com/cuedeck/worker/internal/storage"
	"github.com/cuedeck/worker/internal/telemetry"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/trace"
)

// Extractor abstracts platform extraction for unit testing.
type Extractor interface {
	Extract(ctx context.Context, job model.IngestJob) (*extractors.Result, error)
}

// MediaProcessor abstracts cover download/resize/encode/blurhash processing.
type MediaProcessor interface {
	DownloadAndProcess(ctx context.Context, rawURL string) (*media.ProcessedImage, error)
}

// Service orchestrates CueDeck's async ingestion stages across RabbitMQ queues.
type Service struct {
	store     db.Store
	object    storage.ObjectStore
	search    search.Indexer
	events    events.Publisher
	publisher queue.JobPublisher
	extractor Extractor
	mediaProc MediaProcessor
	metrics   *telemetry.Metrics
	tracer    trace.Tracer
	logger    *slog.Logger
}

// NewService wires all pipeline dependencies.
func NewService(
	store db.Store,
	object storage.ObjectStore,
	indexer search.Indexer,
	ev events.Publisher,
	publisher queue.JobPublisher,
	extractor Extractor,
	mediaProc MediaProcessor,
	metrics *telemetry.Metrics,
	tracer trace.Tracer,
	logger *slog.Logger,
) *Service {
	return &Service{
		store:     store,
		object:    object,
		search:    indexer,
		events:    ev,
		publisher: publisher,
		extractor: extractor,
		mediaProc: mediaProc,
		metrics:   metrics,
		tracer:    tracer,
		logger:    logger,
	}
}

// Handle dispatches a queued job to its stage handler.
func (s *Service) Handle(ctx context.Context, queueName string, job model.IngestJob) error {
	if job.ItemID == "" || job.UserID == "" {
		return queue.Permanent(fmt.Errorf("missing itemId or userId in job %q", job.JobID))
	}

	ctx, span := s.tracer.Start(ctx, "worker."+queueName, trace.WithAttributes(
		attribute.String("cuedeck.item_id", job.ItemID),
		attribute.String("cuedeck.user_id", job.UserID),
		attribute.String("cuedeck.source_type", string(job.SourceType)),
		attribute.Int("cuedeck.attempt", job.Attempt),
	))
	defer span.End()

	switch queueName {
	case queue.QueueMetadata:
		return s.handleMetadata(ctx, job)
	case queue.QueueCover:
		return s.handleCover(ctx, job)
	case queue.QueueSearch:
		return s.handleSearch(ctx, job)
	default:
		return queue.Permanent(fmt.Errorf("unknown queue %q", queueName))
	}
}

// RecordPermanentFailure updates Postgres and notifies connected clients when a job lands in DLQ.
func (s *Service) RecordPermanentFailure(ctx context.Context, queueName string, job model.IngestJob, err error) {
	if job.ItemID == "" {
		return
	}
	msg := fmt.Sprintf("[%s] %s", queueName, err.Error())
	if dbErr := s.store.MarkFailed(ctx, job.ItemID, msg); dbErr != nil {
		s.logger.Error("failed to mark item failed in db", "itemId", job.ItemID, "error", dbErr)
	}
	if job.UserID == "" {
		return
	}
	_ = s.store.InsertSyncEvent(ctx, job.UserID, "media_item", job.ItemID, "enriched", map[string]any{
		"ingestStatus": string(model.IngestFailed),
		"ingestError":  msg,
	})
	_ = s.events.PublishItemIngestFailed(ctx, job.UserID, job.ItemID, map[string]any{
		"ingestStatus": string(model.IngestFailed),
		"ingestError":  msg,
	})
}

func (s *Service) handleMetadata(ctx context.Context, job model.IngestJob) error {
	if job.URL == "" {
		return queue.Permanent(fmt.Errorf("missing url for metadata job item=%s", job.ItemID))
	}

	res, err := s.extractor.Extract(ctx, job)
	if err != nil {
		return fmt.Errorf("extract metadata (%s): %w", job.SourceType, err)
	}

	status := model.IngestReady
	ingestErr := ""
	if res.Partial {
		status = model.IngestPartial
		ingestErr = res.PartialReason
	}

	upd := model.MetadataUpdate{
		SourceType:      res.SourceType,
		CanonicalURL:    res.CanonicalURL,
		Title:           res.Title,
		AuthorName:      res.AuthorName,
		AuthorHandle:    res.AuthorHandle,
		PreviewExcerpt:  res.PreviewExcerpt,
		DurationSeconds: res.DurationSeconds,
		ReadTimeSeconds: res.ReadTimeSeconds,
		ReaderMarkdown:  res.ReaderMarkdown,
		Chapters:        res.Chapters,
		Transcript:      res.Transcript,
		IngestStatus:    status,
		IngestError:     ingestErr,
	}
	if err := s.store.UpdateMetadata(ctx, job.ItemID, upd); err != nil {
		return fmt.Errorf("persist metadata: %w", err)
	}

	// Enqueue cover optimization & media archiving.
	coverJob := model.IngestJob{
		JobID:           job.JobID + ":cover",
		ItemID:          job.ItemID,
		UserID:          job.UserID,
		URL:             res.CanonicalURL,
		SourceType:      res.SourceType,
		CoverURL:        firstNonEmpty(res.CoverURL, job.CoverURL),
		Title:           res.Title,
		AuthorName:      res.AuthorName,
		AuthorHandle:    res.AuthorHandle,
		AuthorAvatarURL: firstNonEmpty(res.AuthorAvatarURL, job.AuthorAvatarURL),
		MediaURLs:       res.MediaURLs,
		Attempt:         0,
	}
	if s.publisher != nil {
		if err := s.publisher.Publish(ctx, queue.QueueCover, coverJob); err != nil {
			return fmt.Errorf("enqueue cover job: %w", err)
		}
	}

	// Also queue search indexing right away so text/transcript becomes searchable quickly.
	searchJob := model.IngestJob{
		JobID:      job.JobID + ":search",
		ItemID:     job.ItemID,
		UserID:     job.UserID,
		URL:        res.CanonicalURL,
		SourceType: res.SourceType,
		Attempt:    0,
	}
	if s.publisher != nil {
		if err := s.publisher.Publish(ctx, queue.QueueSearch, searchJob); err != nil {
			s.logger.Warn("failed to enqueue search job after metadata", "itemId", job.ItemID, "error", err)
		}
	}

	if res.Partial {
		s.metrics.IngestJobsTotal.WithLabelValues(string(res.SourceType), queue.QueueMetadata, "partial").Inc()
	}
	s.logger.Info("metadata extracted",
		"itemId", job.ItemID,
		"source", res.SourceType,
		"status", status,
		"chapters", len(res.Chapters),
		"transcriptSegments", len(res.Transcript),
	)
	return nil
}

func (s *Service) handleCover(ctx context.Context, job model.IngestJob) error {
	item, err := s.store.GetMediaItem(ctx, job.ItemID)
	if err != nil {
		return err
	}

	source := job.SourceType
	if !source.IsValid() {
		source = item.SourceType
	}
	title := firstNonEmpty(job.Title, item.Title)
	author := firstNonEmpty(job.AuthorName, item.AuthorName)
	handle := firstNonEmpty(job.AuthorHandle, item.AuthorHandle)
	canonical := firstNonEmpty(item.CanonicalURL, job.URL)

	var (
		coverKey      string
		coverBlurhash string
		avatarKey     string
		mediaKeys     []string
	)

	// 1. Download, resize, encode, blurhash, and upload remote cover if available.
	if job.CoverURL != "" {
		t0 := time.Now()
		processed, dlErr := s.mediaProc.DownloadAndProcess(ctx, job.CoverURL)
		s.metrics.CoverProcessingTime.WithLabelValues(string(source), "false").Observe(time.Since(t0).Seconds())

		if dlErr == nil {
			key := fmt.Sprintf("covers/%s/%s%s", job.UserID, job.ItemID, processed.Extension)
			if err := s.object.PutObject(ctx, key, processed.Data, processed.ContentType); err != nil {
				return fmt.Errorf("upload cover %s: %w", key, err)
			}
			coverKey = key
			coverBlurhash = processed.Blurhash
		} else {
			s.logger.Warn("remote cover failed; generating deterministic fallback card",
				"itemId", job.ItemID,
				"coverUrl", job.CoverURL,
				"error", dlErr,
			)
		}
	}

	// 2. Deterministic typographic fallback cover when no remote image succeeded.
	if coverKey == "" {
		t0 := time.Now()
		svgBytes, bh := media.GenerateFallbackCoverSVG(media.FallbackCoverInput{
			ItemID:          job.ItemID,
			SourceType:      source,
			Title:           title,
			AuthorName:      author,
			AuthorHandle:    handle,
			CanonicalURL:    canonical,
			DurationSeconds: item.DurationSeconds,
			ReadTimeSeconds: item.ReadTimeSeconds,
		})
		key := fmt.Sprintf("covers/%s/%s_fallback.svg", job.UserID, job.ItemID)
		if err := s.object.PutObject(ctx, key, svgBytes, "image/svg+xml"); err != nil {
			return fmt.Errorf("upload fallback cover %s: %w", key, err)
		}
		coverKey = key
		coverBlurhash = bh
		s.metrics.CoverProcessingTime.WithLabelValues(string(source), "true").Observe(time.Since(t0).Seconds())
	}

	// 3. Optional author avatar archiving.
	if job.AuthorAvatarURL != "" {
		if av, err := s.mediaProc.DownloadAndProcess(ctx, job.AuthorAvatarURL); err == nil {
			key := fmt.Sprintf("avatars/%s/%s%s", job.UserID, job.ItemID, av.Extension)
			if err := s.object.PutObject(ctx, key, av.Data, av.ContentType); err == nil {
				avatarKey = key
			}
		}
	}

	// 4. Archive additional media URLs (LinkedIn carousels, X post attachments).
	for i, mediaURL := range job.MediaURLs {
		if i >= 12 { // sane cap per post
			break
		}
		t0 := time.Now()
		processed, err := s.mediaProc.DownloadAndProcess(ctx, mediaURL)
		if err != nil {
			s.logger.Warn("failed to archive media attachment", "itemId", job.ItemID, "index", i, "error", err)
			continue
		}
		key := fmt.Sprintf("media/%s/%s/%d%s", job.UserID, job.ItemID, i, processed.Extension)
		if err := s.object.PutObject(ctx, key, processed.Data, processed.ContentType); err != nil {
			s.logger.Warn("failed to upload archived media attachment", "itemId", job.ItemID, "key", key, "error", err)
			continue
		}
		mediaKeys = append(mediaKeys, key)
		s.metrics.CoverProcessingTime.WithLabelValues(string(source), "false").Observe(time.Since(t0).Seconds())
	}

	if err := s.store.UpdateCover(ctx, job.ItemID, model.CoverUpdate{
		CoverImageKey:   coverKey,
		CoverBlurhash:   coverBlurhash,
		AuthorAvatarKey: avatarKey,
		MediaKeys:       mediaKeys,
	}); err != nil {
		return fmt.Errorf("persist cover update: %w", err)
	}

	// Notify downstream delta-sync + live WebSocket clients + refresh search doc with cover key.
	payload := map[string]any{
		"ingestStatus":    string(item.IngestStatus),
		"title":           title,
		"coverImageKey":   coverKey,
		"coverBlurhash":   coverBlurhash,
		"durationSeconds": item.DurationSeconds,
		"readTimeSeconds": item.ReadTimeSeconds,
	}
	if err := s.store.InsertSyncEvent(ctx, job.UserID, "media_item", job.ItemID, "enriched", payload); err != nil {
		s.logger.Warn("failed to insert sync_event on enrichment", "itemId", job.ItemID, "error", err)
	}
	if err := s.events.PublishItemEnriched(ctx, job.UserID, job.ItemID, payload); err != nil {
		s.logger.Warn("failed to publish item.enriched event", "itemId", job.ItemID, "error", err)
	}

	if s.publisher != nil {
		_ = s.publisher.Publish(ctx, queue.QueueSearch, model.IngestJob{
			JobID:      job.JobID + ":search",
			ItemID:     job.ItemID,
			UserID:     job.UserID,
			URL:        canonical,
			SourceType: source,
		})
	}

	s.logger.Info("cover processed",
		"itemId", job.ItemID,
		"coverKey", coverKey,
		"archivedMedia", len(mediaKeys),
	)
	return nil
}

func (s *Service) handleSearch(ctx context.Context, job model.IngestJob) error {
	item, err := s.store.GetMediaItem(ctx, job.ItemID)
	if err != nil {
		return err
	}

	t0 := time.Now()
	if err := s.search.IndexMediaItem(ctx, item); err != nil {
		s.metrics.SearchIndexErrors.WithLabelValues(search.IndexMediaItems).Inc()
		return fmt.Errorf("index media_item: %w", err)
	}
	s.metrics.SearchIndexDuration.WithLabelValues(search.IndexMediaItems).Observe(time.Since(t0).Seconds())

	if len(item.Transcript) > 0 {
		t1 := time.Now()
		if err := s.search.IndexTranscript(ctx, item); err != nil {
			s.metrics.SearchIndexErrors.WithLabelValues(search.IndexTranscripts).Inc()
			return fmt.Errorf("index transcripts: %w", err)
		}
		s.metrics.SearchIndexDuration.WithLabelValues(search.IndexTranscripts).Observe(time.Since(t1).Seconds())
	}

	highlights, err := s.store.GetHighlightsByItem(ctx, job.ItemID)
	if err == nil && len(highlights) > 0 {
		t2 := time.Now()
		if err := s.search.IndexHighlights(ctx, item, highlights); err != nil {
			s.metrics.SearchIndexErrors.WithLabelValues(search.IndexHighlights).Inc()
			return fmt.Errorf("index highlights: %w", err)
		}
		s.metrics.SearchIndexDuration.WithLabelValues(search.IndexHighlights).Observe(time.Since(t2).Seconds())
	}

	s.logger.Info("search indexes updated",
		"itemId", job.ItemID,
		"transcriptSegments", len(item.Transcript),
		"highlights", len(highlights),
	)
	return nil
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if v != "" {
			return v
		}
	}
	return ""
}
