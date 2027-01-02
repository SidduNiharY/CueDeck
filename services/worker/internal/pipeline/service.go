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

// Extractor abstracts platform preview extraction for unit testing.
type Extractor interface {
	Extract(ctx context.Context, job model.IngestJob) (*extractors.Result, error)
}

// MediaProcessor abstracts cover download/resize/encode/blurhash processing.
type MediaProcessor interface {
	DownloadAndProcess(ctx context.Context, rawURL string) (*media.ProcessedImage, error)
}

// Service orchestrates CueDeck v2 async link-preview & permanent cover archiving.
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

// RecordPermanentFailure updates Postgres, records a sync event, and notifies clients via Redis.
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
		return fmt.Errorf("extract preview metadata (%s): %w", job.SourceType, err)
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
		Domain:          res.Domain,
		Title:           res.Title,
		AuthorName:      res.AuthorName,
		AuthorHandle:    res.AuthorHandle,
		SavedExcerpt:    res.SavedExcerpt,
		DurationSeconds: res.DurationSeconds,
		ReadTimeSeconds: res.ReadTimeSeconds,
		IngestStatus:    status,
		IngestError:     ingestErr,
	}
	if err := s.store.UpdateMetadata(ctx, job.ItemID, upd); err != nil {
		return fmt.Errorf("persist metadata: %w", err)
	}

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
		Attempt:         0,
	}
	if s.publisher != nil {
		if err := s.publisher.Publish(ctx, queue.QueueCover, coverJob); err != nil {
			return fmt.Errorf("enqueue cover job: %w", err)
		}
		if err := s.publisher.Publish(ctx, queue.QueueSearch, model.IngestJob{
			JobID:      job.JobID + ":search",
			ItemID:     job.ItemID,
			UserID:     job.UserID,
			URL:        res.CanonicalURL,
			SourceType: res.SourceType,
		}); err != nil {
			s.logger.Warn("failed to enqueue search job after metadata", "itemId", job.ItemID, "error", err)
		}
	}

	if res.Partial {
		s.metrics.IngestJobsTotal.WithLabelValues(string(res.SourceType), queue.QueueMetadata, "partial").Inc()
	}
	s.logger.Info("preview metadata extracted",
		"itemId", job.ItemID,
		"source", res.SourceType,
		"domain", res.Domain,
		"status", status,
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
	domain := firstNonEmpty(item.Domain, extractors.DomainName(firstNonEmpty(item.CanonicalURL, job.URL)))
	canonical := firstNonEmpty(item.CanonicalURL, job.URL)

	var (
		coverKey      string
		coverBlurhash string
		avatarKey     string
	)

	// 1. Download, resize (max 1200px), encode, blurhash, and upload remote cover image.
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
			s.logger.Warn("remote cover failed; generating minimal typographic fallback",
				"itemId", job.ItemID,
				"coverUrl", job.CoverURL,
				"error", dlErr,
			)
		}
	}

	// 2. Minimal deterministic typographic fallback card (title + domain + subtle accent).
	if coverKey == "" {
		t0 := time.Now()
		svgBytes, bh := media.GenerateFallbackCoverSVG(media.FallbackCoverInput{
			ItemID:          job.ItemID,
			SourceType:      source,
			Title:           title,
			Domain:          domain,
			AuthorName:      author,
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

	// 3. Optional lightweight author avatar archiving.
	if job.AuthorAvatarURL != "" {
		if av, err := s.mediaProc.DownloadAndProcess(ctx, job.AuthorAvatarURL); err == nil {
			key := fmt.Sprintf("avatars/%s/%s%s", job.UserID, job.ItemID, av.Extension)
			if err := s.object.PutObject(ctx, key, av.Data, av.ContentType); err == nil {
				avatarKey = key
			}
		}
	}

	if err := s.store.UpdateCover(ctx, job.ItemID, model.CoverUpdate{
		CoverImageKey:   coverKey,
		CoverBlurhash:   coverBlurhash,
		AuthorAvatarKey: avatarKey,
	}); err != nil {
		return fmt.Errorf("persist cover update: %w", err)
	}

	payload := map[string]any{
		"ingestStatus":    string(item.IngestStatus),
		"title":           title,
		"domain":          domain,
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

	s.logger.Info("cover processed", "itemId", job.ItemID, "coverKey", coverKey)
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

	s.logger.Info("media_items search index updated", "itemId", job.ItemID)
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
