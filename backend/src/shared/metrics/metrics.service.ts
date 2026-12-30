import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';

const WINDOW = 2_000;

/** Rolling window of request latencies and error counts — real numbers for System Analytics. */
@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private readonly durations: number[] = [];
  private requests = 0;
  private serverErrors = 0;

  record(ms: number, status: number) {
    this.requests += 1;
    if (status >= 500) this.serverErrors += 1;
    this.durations.push(ms);
    if (this.durations.length > WINDOW) this.durations.shift();
  }

  snapshot() {
    const sorted = [...this.durations].sort((a, b) => a - b);
    const pct = (p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] : 0);
    return {
      uptimeSeconds: Math.round((Date.now() - this.startedAt) / 1000),
      requests: this.requests,
      serverErrors: this.serverErrors,
      successRate: this.requests ? Math.round(((this.requests - this.serverErrors) / this.requests) * 10_000) / 100 : 100,
      latencyMs: { p50: pct(50), p95: pct(95), samples: sorted.length },
    };
  }
}

@Injectable()
export class MetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: MetricsService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const start = Date.now();
    const res = ctx.switchToHttp().getResponse();
    return next.handle().pipe(
      tap({
        next: () => this.metrics.record(Date.now() - start, res.statusCode),
        error: (err) => this.metrics.record(Date.now() - start, typeof err?.getStatus === 'function' ? err.getStatus() : 500),
      }),
    );
  }
}
