package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/cuedeck/worker/internal/config"
	"github.com/cuedeck/worker/internal/db"
	"github.com/cuedeck/worker/internal/events"
	"github.com/cuedeck/worker/internal/extractors"
	"github.com/cuedeck/worker/internal/media"
	"github.com/cuedeck/worker/internal/model"
	"github.com/cuedeck/worker/internal/pipeline"
	"github.com/cuedeck/worker/internal/queue"
	"github.com/cuedeck/worker/internal/search"
	"github.com/cuedeck/worker/internal/storage"
	"github.com/cuedeck/worker/internal/telemetry"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintf(os.Stderr, "fatal: %v\n", err)
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	logger := telemetry.NewLogger(cfg.LogLevel)
	logger.Info("starting cuedeck worker",
		"service", cfg.ServiceName,
		"version", cfg.Version,
		"httpPort", cfg.HTTPPort,
		"concurrency", cfg.WorkerCount,
	)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	tracer, shutdownTracer, err := telemetry.InitTracer(ctx, cfg.ServiceName, cfg.Version, cfg.OTLPEndpoint)
	if err != nil {
		return fmt.Errorf("init tracer: %w", err)
	}
	defer func() {
		shCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = shutdownTracer(shCtx)
	}()

	metrics := telemetry.NewMetrics()

	pgStore, err := db.NewPostgresStore(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pgStore.Close()

	minioStore, err := storage.NewMinIOStore(
		ctx,
		cfg.MinIOEndpoint,
		cfg.MinIOAccessKey,
		cfg.MinIOSecretKey,
		cfg.MinIOBucket,
		cfg.MinIORegion,
		cfg.MinIOUseSSL,
	)
	if err != nil {
		return err
	}

	redisPub, err := events.NewRedisPublisher(ctx, cfg.RedisURL)
	if err != nil {
		return err
	}
	defer func() { _ = redisPub.Close() }()

	meiliClient := search.NewClient(cfg.MeilisearchURL, cfg.MeilisearchAPIKey, cfg.MinIOPublicURL, 10*time.Second)
	if err := meiliClient.EnsureIndexes(ctx); err != nil {
		logger.Warn("meilisearch index initialization deferred", "error", err)
	}

	extractorRouter := extractors.NewRouter(cfg.HTTPTimeout, cfg.HTTPUserAgent, cfg.YouTubeAPIKey)
	mediaProcessor := media.NewProcessor(
		cfg.HTTPTimeout,
		cfg.HTTPUserAgent,
		cfg.CoverMaxWidth,
		cfg.CoverMaxBytes,
		cfg.CoverJPEGQuality,
		cfg.CoverFormat,
	)

	var svc *pipeline.Service
	mqClient, err := queue.Dial(
		cfg.RabbitMQURL,
		cfg.QueuePrefetch,
		cfg.WorkerCount,
		cfg.MaxRetries,
		cfg.RetryBaseBackoff,
		logger,
		metrics,
		func(fctx context.Context, queueName string, job model.IngestJob, jobErr error) {
			if svc != nil {
				svc.RecordPermanentFailure(fctx, queueName, job, jobErr)
			}
		},
	)
	if err != nil {
		return err
	}
	defer func() { _ = mqClient.Close() }()

	svc = pipeline.NewService(
		pgStore,
		minioStore,
		meiliClient,
		redisPub,
		mqClient,
		extractorRouter,
		mediaProcessor,
		metrics,
		tracer,
		logger,
	)

	checks := map[string]telemetry.ReadinessCheck{
		"postgres":    pgStore.Ping,
		"rabbitmq":    mqClient.Ping,
		"redis":       redisPub.Ping,
		"minio":       minioStore.Ping,
		"meilisearch": meiliClient.Ping,
	}
	httpSrv := telemetry.NewHTTPServer(cfg.HTTPPort, cfg.ServiceName, cfg.Version, metrics, checks)

	httpErrCh := make(chan error, 1)
	go func() {
		logger.Info("operational http server listening", "addr", httpSrv.Addr)
		if err := httpSrv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			httpErrCh <- err
		}
	}()

	mqClient.StartQueueDepthPoller(ctx, cfg.QueueDepthPollPeriod)

	consumerErrCh := make(chan error, 1)
	go func() {
		consumerErrCh <- mqClient.StartConsumers(ctx, svc.Handle)
	}()

	var runErr error
	select {
	case <-ctx.Done():
		logger.Info("shutdown signal received; draining active jobs")
	case err := <-httpErrCh:
		runErr = fmt.Errorf("http server: %w", err)
		stop()
	case err := <-consumerErrCh:
		if err != nil {
			runErr = fmt.Errorf("rabbitmq consumer: %w", err)
		}
		stop()
	}

	shCtx, cancel := context.WithTimeout(context.Background(), cfg.ShutdownTimeout)
	defer cancel()
	if err := httpSrv.Shutdown(shCtx); err != nil {
		logger.Warn("http server shutdown error", "error", err)
	}

	return runErr
}
