import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { MetricsService } from './metrics.service';

@Injectable()
export class HttpMetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const start = process.hrtime.bigint();
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    const method = req.method;
    const routePath = (req.route as { path?: string } | undefined)?.path;
    const route = routePath
      ? `${req.baseUrl || ''}${routePath}`
      : req.path || 'unknown';

    const record = (statusCode: number) => {
      if (route === '/metrics' || route === '/healthz' || route === '/readyz') {
        return;
      }
      const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
      const statusStr = String(statusCode);
      this.metrics.httpRequestDuration.observe(
        { method, route, status_code: statusStr },
        durationSec,
      );
      this.metrics.httpRequestsTotal.inc({
        method,
        route,
        status_code: statusStr,
      });
      this.metrics.cuedeckHttpRequestDuration.observe(
        { method, route },
        durationSec,
      );
      this.metrics.cuedeckHttpRequestsTotal.inc({
        method,
        route,
        status: statusStr,
      });
    };

    return next.handle().pipe(
      tap({
        next: () => record(res.statusCode || 200),
        error: (err: { status?: number }) => record(err?.status || 500),
      }),
    );
  }
}
