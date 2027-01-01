import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { trace, Tracer } from '@opentelemetry/api';
import { Resource } from '@opentelemetry/resources';
import {
  BasicTracerProvider,
  SimpleSpanProcessor,
  SpanExporter,
} from '@opentelemetry/sdk-trace-base';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import * as client from 'prom-client';
import { loadConfig } from '../config/env';

class NoopSpanExporter implements SpanExporter {
  export(_spans: unknown, resultCallback: (result: { code: number }) => void) {
    resultCallback({ code: 0 });
  }
  async shutdown(): Promise<void> {
    return;
  }
}

@Injectable()
export class MetricsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MetricsService.name);
  public readonly registry: client.Registry;
  public readonly httpRequestDuration: client.Histogram<string>;
  public readonly httpRequestsTotal: client.Counter<string>;
  public readonly cuedeckHttpRequestDuration: client.Histogram<string>;
  public readonly cuedeckHttpRequestsTotal: client.Counter<string>;
  public readonly ingestEnqueuedTotal: client.Counter<string>;
  public readonly dlqReplayedTotal: client.Counter<string>;
  public readonly searchDurationSeconds: client.Histogram<string>;
  public readonly cuedeckSearchDurationSeconds: client.Histogram<string>;
  public readonly wsConnectedClients: client.Gauge<string>;
  public readonly cuedeckWsConnectedClients: client.Gauge<string>;
  private tracerProvider?: BasicTracerProvider;

  constructor() {
    this.registry = new client.Registry();
    this.registry.setDefaultLabels({ service: 'cuedeck-api' });

    if (process.env.NODE_ENV !== 'test') {
      client.collectDefaultMetrics({ register: this.registry });
    }

    this.httpRequestDuration = new client.Histogram({
      name: 'cuedeck_api_http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.005, 0.015, 0.05, 0.1, 0.15, 0.3, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });

    this.httpRequestsTotal = new client.Counter({
      name: 'cuedeck_api_http_requests_total',
      help: 'Total HTTP requests served by CueDeck API',
      labelNames: ['method', 'route', 'status_code'],
      registers: [this.registry],
    });

    this.cuedeckHttpRequestDuration = new client.Histogram({
      name: 'cuedeck_http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds (CONTRACT §9 / Grafana)',
      labelNames: ['method', 'route'],
      buckets: [0.005, 0.015, 0.05, 0.1, 0.15, 0.3, 0.5, 1, 2.5, 5],
      registers: [this.registry],
    });

    this.cuedeckHttpRequestsTotal = new client.Counter({
      name: 'cuedeck_http_requests_total',
      help: 'Total HTTP requests served by CueDeck API (CONTRACT §9)',
      labelNames: ['method', 'route', 'status'],
      registers: [this.registry],
    });

    this.ingestEnqueuedTotal = new client.Counter({
      name: 'cuedeck_api_ingest_enqueued_total',
      help: 'Total ingest jobs published to RabbitMQ by source platform',
      labelNames: ['source_type', 'status'],
      registers: [this.registry],
    });

    this.dlqReplayedTotal = new client.Counter({
      name: 'cuedeck_api_dlq_replayed_total',
      help: 'Total failed jobs replayed from ingest.dlq',
      registers: [this.registry],
    });

    this.searchDurationSeconds = new client.Histogram({
      name: 'cuedeck_api_search_duration_seconds',
      help: 'Search query latency in seconds',
      labelNames: ['engine'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.15, 0.3, 0.5, 1],
      registers: [this.registry],
    });

    this.cuedeckSearchDurationSeconds = new client.Histogram({
      name: 'cuedeck_search_duration_seconds',
      help: 'Search query latency in seconds (CONTRACT §9 / Grafana)',
      labelNames: ['engine'],
      buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.15, 0.3, 0.5, 1],
      registers: [this.registry],
    });

    this.wsConnectedClients = new client.Gauge({
      name: 'cuedeck_api_ws_connected_clients',
      help: 'Current number of connected WebSocket clients',
      registers: [this.registry],
    });

    this.cuedeckWsConnectedClients = new client.Gauge({
      name: 'cuedeck_ws_connected_clients',
      help: 'Current number of connected WebSocket clients (CONTRACT §9)',
      registers: [this.registry],
    });
  }

  onModuleInit(): void {
    const config = loadConfig();
    this.tracerProvider = new BasicTracerProvider({
      resource: new Resource({
        [ATTR_SERVICE_NAME]: config.otelServiceName,
      }),
    });
    this.tracerProvider.addSpanProcessor(
      new SimpleSpanProcessor(new NoopSpanExporter()),
    );
    this.tracerProvider.register();
    this.logger.log(
      `OpenTelemetry initialized for service "${config.otelServiceName}"`,
    );
  }

  getTracer(): Tracer {
    return trace.getTracer('cuedeck-api');
  }

  async getMetricsText(): Promise<string> {
    return this.registry.metrics();
  }

  getContentType(): string {
    return this.registry.contentType;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.tracerProvider) {
      await this.tracerProvider.shutdown().catch(() => undefined);
    }
  }
}
