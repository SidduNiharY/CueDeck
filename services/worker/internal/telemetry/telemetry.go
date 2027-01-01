package telemetry

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"time"

	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/exporters/otlp/otlptrace/otlptracehttp"
	"go.opentelemetry.io/otel/propagation"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
	"go.opentelemetry.io/otel/trace"
)

// Metrics bundles all Prometheus collectors exported by the CueDeck Go worker.
type Metrics struct {
	Registry *prometheus.Registry

	IngestJobsTotal     *prometheus.CounterVec
	IngestDuration      *prometheus.HistogramVec
	CoverProcessingTime *prometheus.HistogramVec
	IngestRetriesTotal  *prometheus.CounterVec
	IngestDLQTotal      *prometheus.CounterVec
	QueueDepth          *prometheus.GaugeVec
	ActiveJobs          *prometheus.GaugeVec
	SearchIndexDuration *prometheus.HistogramVec
	SearchIndexErrors   *prometheus.CounterVec
}

// NewMetrics registers all worker Prometheus metrics matching docs/CONTRACT.md §9,
// Prometheus alert rules, and Grafana pipeline dashboards.
func NewMetrics() *Metrics {
	reg := prometheus.NewRegistry()
	reg.MustRegister(
		prometheus.NewProcessCollector(prometheus.ProcessCollectorOpts{}),
		prometheus.NewGoCollector(),
	)

	m := &Metrics{
		Registry: reg,
		IngestJobsTotal: prometheus.NewCounterVec(prometheus.CounterOpts{
			Namespace: "cuedeck",
			Name:      "ingest_jobs_total",
			Help:      "Total number of ingestion jobs processed by source_type, queue, and outcome status.",
		}, []string{"source_type", "queue", "status"}),
		IngestDuration: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Namespace: "cuedeck",
			Name:      "ingest_job_duration_seconds",
			Help:      "Latency of ingestion job execution in seconds.",
			Buckets:   []float64{0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 45},
		}, []string{"source_type", "queue"}),
		CoverProcessingTime: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Namespace: "cuedeck",
			Name:      "cover_processing_duration_seconds",
			Help:      "Latency of cover download, resize, encode, blurhash, and upload.",
			Buckets:   []float64{0.02, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10},
		}, []string{"source_type", "fallback"}),
		IngestRetriesTotal: prometheus.NewCounterVec(prometheus.CounterOpts{
			Namespace: "cuedeck",
			Name:      "ingest_retries_total",
			Help:      "Total number of ingestion job retries by source_type and queue.",
		}, []string{"source_type", "queue"}),
		IngestDLQTotal: prometheus.NewCounterVec(prometheus.CounterOpts{
			Namespace: "cuedeck",
			Name:      "ingest_dlq_total",
			Help:      "Total number of ingestion jobs routed to ingest.dlq by source_type.",
		}, []string{"source_type"}),
		QueueDepth: prometheus.NewGaugeVec(prometheus.GaugeOpts{
			Namespace: "cuedeck_worker",
			Name:      "queue_depth",
			Help:      "Observed RabbitMQ queue message depth.",
		}, []string{"queue"}),
		ActiveJobs: prometheus.NewGaugeVec(prometheus.GaugeOpts{
			Namespace: "cuedeck_worker",
			Name:      "active_jobs",
			Help:      "Number of ingestion jobs currently executing inside this worker process.",
		}, []string{"queue"}),
		SearchIndexDuration: prometheus.NewHistogramVec(prometheus.HistogramOpts{
			Namespace: "cuedeck_worker",
			Name:      "search_index_duration_seconds",
			Help:      "Latency of Meilisearch document indexing calls.",
			Buckets:   []float64{0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5},
		}, []string{"index"}),
		SearchIndexErrors: prometheus.NewCounterVec(prometheus.CounterOpts{
			Namespace: "cuedeck_worker",
			Name:      "search_index_errors_total",
			Help:      "Total Meilisearch indexing errors by index name.",
		}, []string{"index"}),
	}

	reg.MustRegister(
		m.IngestJobsTotal,
		m.IngestDuration,
		m.CoverProcessingTime,
		m.IngestRetriesTotal,
		m.IngestDLQTotal,
		m.QueueDepth,
		m.ActiveJobs,
		m.SearchIndexDuration,
		m.SearchIndexErrors,
	)
	return m
}

// InitTracer initializes OpenTelemetry tracing when OTLP endpoint is configured,
// returning a shutdown callback and the tracer.
func InitTracer(ctx context.Context, serviceName, version, otlpEndpoint string) (trace.Tracer, func(context.Context) error, error) {
	otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(
		propagation.TraceContext{},
		propagation.Baggage{},
	))

	if otlpEndpoint == "" {
		return otel.Tracer(serviceName), func(context.Context) error { return nil }, nil
	}

	exp, err := otlptracehttp.New(ctx,
		otlptracehttp.WithEndpointURL(otlpEndpoint),
		otlptracehttp.WithInsecure(),
	)
	if err != nil {
		return nil, nil, fmt.Errorf("create OTLP trace exporter: %w", err)
	}

	res, err := resource.New(ctx,
		resource.WithAttributes(
			semconv.ServiceNameKey.String(serviceName),
			semconv.ServiceVersionKey.String(version),
		),
	)
	if err != nil {
		return nil, nil, fmt.Errorf("create OTel resource: %w", err)
	}

	tp := sdktrace.NewTracerProvider(
		sdktrace.WithBatcher(exp),
		sdktrace.WithResource(res),
	)
	otel.SetTracerProvider(tp)

	return tp.Tracer(serviceName), tp.Shutdown, nil
}

// NewLogger creates a structured JSON logger configured with the desired level.
func NewLogger(level string) *slog.Logger {
	var lvl slog.Level
	switch level {
	case "debug":
		lvl = slog.LevelDebug
	case "warn":
		lvl = slog.LevelWarn
	case "error":
		lvl = slog.LevelError
	default:
		lvl = slog.LevelInfo
	}
	return slog.New(slog.NewJSONHandler(
		logWriter{},
		&slog.HandlerOptions{Level: lvl},
	))
}

type logWriter struct{}

func (logWriter) Write(p []byte) (int, error) {
	return fmt.Fprint(osStdout(), string(p))
}

// ReadinessCheck evaluates a named dependency and returns an error if not ready.
type ReadinessCheck func(ctx context.Context) error

// NewHTTPServer builds the worker operational HTTP server exposing /healthz, /readyz, and /metrics.
func NewHTTPServer(port int, serviceName, version string, metrics *Metrics, checks map[string]ReadinessCheck) *http.Server {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":    "ok",
			"service":   serviceName,
			"version":   version,
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	})

	mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
		ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
		defer cancel()

		details := make(map[string]string, len(checks))
		allOK := true
		for name, fn := range checks {
			if err := fn(ctx); err != nil {
				details[name] = err.Error()
				allOK = false
			} else {
				details[name] = "ok"
			}
		}

		status := http.StatusOK
		state := "ready"
		if !allOK {
			status = http.StatusServiceUnavailable
			state = "degraded"
		}

		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":    state,
			"service":   serviceName,
			"checks":    details,
			"timestamp": time.Now().UTC().Format(time.RFC3339),
		})
	})

	mux.Handle("GET /metrics", promhttp.HandlerFor(metrics.Registry, promhttp.HandlerOpts{}))

	return &http.Server{
		Addr:              fmt.Sprintf(":%d", port),
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}
}
