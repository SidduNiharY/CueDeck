package config

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds all runtime configuration for the CueDeck Go worker.
type Config struct {
	ServiceName string
	Environment string
	Version     string
	HTTPPort    int
	LogLevel    string

	// PostgreSQL
	DatabaseURL string

	// RabbitMQ
	RabbitMQURL      string
	QueuePrefetch    int
	WorkerCount      int
	MaxRetries       int
	RetryBaseBackoff time.Duration

	// MinIO / S3
	MinIOEndpoint  string
	MinIOAccessKey string
	MinIOSecretKey string
	MinIOBucket    string
	MinIOUseSSL    bool
	MinIORegion    string
	MinIOPublicURL string

	// Redis
	RedisURL string

	// Meilisearch
	MeilisearchURL    string
	MeilisearchAPIKey string

	// Extractors & Media
	YouTubeAPIKey    string
	HTTPUserAgent    string
	HTTPTimeout      time.Duration
	CoverMaxWidth    int
	CoverMaxBytes    int64
	CoverJPEGQuality int
	CoverFormat      string // "auto", "webp", or "jpeg"

	// Observability
	OTLPEndpoint         string
	QueueDepthPollPeriod time.Duration
	ShutdownTimeout      time.Duration
}

// Load reads configuration from environment variables with sane local-dev defaults
// matching the shared CueDeck architecture constants.
func Load() (*Config, error) {
	cfg := &Config{
		ServiceName: getEnv("OTEL_SERVICE_NAME", getEnv("SERVICE_NAME", "cuedeck-worker")),
		Environment: getEnv("NODE_ENV", getEnv("APP_ENV", "development")),
		Version:     getEnv("APP_VERSION", "0.1.0"),
		HTTPPort:    getEnvInt("WORKER_HTTP_PORT", getEnvInt("PORT", 8081)),
		LogLevel:    getEnv("LOG_LEVEL", "info"),

		DatabaseURL: getEnv("DATABASE_URL", "postgres://cuedeck:cuedeck_dev_password@localhost:5432/cuedeck?sslmode=disable"),

		RabbitMQURL:      getEnv("RABBITMQ_URL", "amqp://cuedeck:cuedeck_dev_password@localhost:5672/"),
		QueuePrefetch:    getEnvInt("WORKER_PREFETCH", 4),
		WorkerCount:      getEnvInt("WORKER_CONCURRENCY", 4),
		MaxRetries:       getEnvInt("WORKER_MAX_RETRIES", 3),
		RetryBaseBackoff: getEnvDuration("WORKER_RETRY_BASE_BACKOFF", 2*time.Second),

		MinIOEndpoint:  stripScheme(getEnv("MINIO_ENDPOINT", getEnv("S3_ENDPOINT", "localhost:9000"))),
		MinIOAccessKey: getEnv("MINIO_ACCESS_KEY", getEnv("MINIO_ROOT_USER", "cuedeck")),
		MinIOSecretKey: getEnv("MINIO_SECRET_KEY", getEnv("MINIO_ROOT_PASSWORD", "cuedeck_dev_password")),
		MinIOBucket:    getEnv("MINIO_BUCKET", "cuedeck-media"),
		MinIOUseSSL:    getEnvBool("MINIO_USE_SSL", strings.HasPrefix(os.Getenv("MINIO_ENDPOINT"), "https://")),
		MinIORegion:    getEnv("MINIO_REGION", "us-east-1"),
		MinIOPublicURL: strings.TrimRight(getEnv("MINIO_PUBLIC_URL", "http://localhost:9000/cuedeck-media"), "/"),

		RedisURL: getEnv("REDIS_URL", "redis://localhost:6379/0"),

		MeilisearchURL:    strings.TrimRight(getEnv("MEILISEARCH_URL", getEnv("MEILI_HOST", "http://localhost:7700")), "/"),
		MeilisearchAPIKey: getEnv("MEILISEARCH_API_KEY", getEnv("MEILISEARCH_MASTER_KEY", getEnv("MEILI_MASTER_KEY", "cuedeck_meili_master_key"))),

		YouTubeAPIKey:    os.Getenv("YOUTUBE_API_KEY"),
		HTTPUserAgent:    getEnv("WORKER_USER_AGENT", "Mozilla/5.0 (compatible; CueDeckBot/1.0; +https://cuedeck.app)"),
		HTTPTimeout:      getEnvDuration("WORKER_HTTP_TIMEOUT", 20*time.Second),
		CoverMaxWidth:    getEnvInt("COVER_MAX_WIDTH", 1200),
		CoverMaxBytes:    int64(getEnvInt("COVER_MAX_BYTES", 15*1024*1024)), // 15 MB
		CoverJPEGQuality: getEnvInt("COVER_JPEG_QUALITY", 82),
		CoverFormat:      strings.ToLower(getEnv("COVER_FORMAT", "auto")),

		OTLPEndpoint:         os.Getenv("OTEL_EXPORTER_OTLP_ENDPOINT"),
		QueueDepthPollPeriod: getEnvDuration("QUEUE_DEPTH_POLL_PERIOD", 15*time.Second),
		ShutdownTimeout:      getEnvDuration("SHUTDOWN_TIMEOUT", 20*time.Second),
	}

	if cfg.HTTPPort <= 0 || cfg.HTTPPort > 65535 {
		return nil, fmt.Errorf("invalid WORKER_HTTP_PORT: %d", cfg.HTTPPort)
	}
	if cfg.WorkerCount <= 0 {
		return nil, fmt.Errorf("invalid WORKER_CONCURRENCY: %d", cfg.WorkerCount)
	}
	if cfg.MaxRetries < 0 {
		return nil, fmt.Errorf("invalid WORKER_MAX_RETRIES: %d", cfg.MaxRetries)
	}
	if cfg.CoverMaxWidth < 64 {
		cfg.CoverMaxWidth = 1200
	}
	if cfg.CoverJPEGQuality < 10 || cfg.CoverJPEGQuality > 100 {
		cfg.CoverJPEGQuality = 82
	}
	if cfg.MinIOPublicURL != "" && cfg.MinIOBucket != "" && !strings.HasSuffix(cfg.MinIOPublicURL, "/"+cfg.MinIOBucket) {
		cfg.MinIOPublicURL = cfg.MinIOPublicURL + "/" + cfg.MinIOBucket
	}
	return cfg, nil
}

func getEnv(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return fallback
	}
	return n
}

func getEnvBool(key string, fallback bool) bool {
	v := strings.TrimSpace(strings.ToLower(os.Getenv(key)))
	if v == "" {
		return fallback
	}
	b, err := strconv.ParseBool(v)
	if err != nil {
		return fallback
	}
	return b
}

func getEnvDuration(key string, fallback time.Duration) time.Duration {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	d, err := time.ParseDuration(v)
	if err != nil {
		return fallback
	}
	return d
}

func stripScheme(endpoint string) string {
	endpoint = strings.TrimPrefix(endpoint, "http://")
	endpoint = strings.TrimPrefix(endpoint, "https://")
	return strings.TrimRight(endpoint, "/")
}
