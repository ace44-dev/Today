import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

const RATE_LIMIT_KEY = 'rate-limit';

interface RateLimitOptions {
  limit: number;
  windowSeconds: number;
}

/** Marshrutga so'rovlar sonini cheklash: @RateLimit(5, 60) — daqiqasiga 5 ta. */
export const RateLimit = (limit: number, windowSeconds: number) =>
  SetMetadata(RATE_LIMIT_KEY, { limit, windowSeconds } satisfies RateLimitOptions);

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Oddiy xotiradagi cheklovchi (qo'shimcha kutubxonasiz).
 * Bitta server nusxasi uchun yetarli; bir nechta nusxa bo'lsa Redis asosidagi
 * yechimga (masalan @nestjs/throttler) o'tish kerak.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();

  constructor(private readonly reflector: Reflector) {
    setInterval(() => this.cleanup(), 60_000).unref();
  }

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.get<RateLimitOptions | undefined>(
      RATE_LIMIT_KEY,
      context.getHandler(),
    );
    if (!options) return true;

    const request = context.switchToHttp().getRequest<Request>();
    // Kirgan foydalanuvchi bo'lsa — uning hisobi bo'yicha (bitta ofis IP'sidagi xodimlar bir-biriga xalal bermasin), aks holda IP bo'yicha.
    const userId = (request as Request & { user?: { sub?: number | string } }).user?.sub;
    const who = userId !== undefined && userId !== null ? `u${userId}` : request.ip ?? 'unknown';
    const key = `${who}:${request.method}:${request.path}`;
    const now = Date.now();

    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowSeconds * 1000 };
      this.buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > options.limit) {
      const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
      throw new HttpException(
        `Juda köp uriniş. ${retryAfter} soniyadan keyin qayta urinib köring.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }

  private cleanup() {
    const now = Date.now();
    for (const [key, bucket] of this.buckets) {
      if (bucket.resetAt <= now) this.buckets.delete(key);
    }
  }
}
