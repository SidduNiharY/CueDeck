import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { loadConfig } from '../../config/env';
import { RedisService } from '../../redis/redis.service';

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly config = loadConfig();

  constructor(private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();

    if (req.path === '/healthz' || req.path === '/readyz' || req.path === '/metrics') {
      return true;
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `cuedeck:ratelimit:${ip}`;
    const result = await this.redis.checkRateLimit(
      key,
      this.config.rateLimitMaxRequests,
      this.config.rateLimitWindowSec,
    );

    res.setHeader('X-RateLimit-Limit', String(this.config.rateLimitMaxRequests));
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    res.setHeader('X-RateLimit-Reset', String(result.resetAt));

    if (!result.allowed) {
      throw new HttpException(
        'Too many requests, please slow down',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
