import { BadRequestException, HttpException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { daysAgo, isoDate, parseDate } from './dates.js';
import { RateLimit, RateLimitGuard } from './rate-limit.guard.js';
import { returnedRows } from './returned-rows.js';

describe('parseDate', () => {
  it('returns the fallback when empty', () => {
    expect(parseDate(undefined, '2026-01-01')).toBe('2026-01-01');
    expect(parseDate('', '2026-01-01')).toBe('2026-01-01');
  });
  it('accepts valid ISO dates', () => {
    expect(parseDate('2026-12-02', 'x')).toBe('2026-12-02');
  });
  it('rejects malformed or impossible dates', () => {
    for (const bad of ['02.12.2026', '2026-13-40', '2026-1-1', 'abc']) {
      expect(() => parseDate(bad, 'x')).toThrow(BadRequestException);
    }
  });
});

describe('date helpers', () => {
  afterEach(() => vi.useRealTimers());
  it('formats and offsets dates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-02T10:00:00Z'));
    expect(isoDate(new Date())).toBe('2026-12-02');
    expect(daysAgo(30)).toBe('2026-11-02');
  });
});

describe('returnedRows', () => {
  it('unwraps the [rows, count] shape of UPDATE/DELETE … RETURNING', () => {
    expect(returnedRows([[{ id: 1 }, { id: 2 }], 2])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(returnedRows([[], 0])).toEqual([]);
  });
  it('passes plain SELECT results through', () => {
    expect(returnedRows([{ id: 1 }])).toEqual([{ id: 1 }]);
    expect(returnedRows([])).toEqual([]);
  });
});

describe('RateLimitGuard', () => {
  class Controller {
    @RateLimit(2, 60)
    limited() {}
    open() {}
  }
  const guard = new RateLimitGuard(new Reflector());
  const ctx = (handler: () => void, ip: string) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ ip, method: 'POST', path: '/login' }) }),
      getHandler: () => handler,
    }) as unknown as ExecutionContext;
  const proto = Controller.prototype;

  it('blocks after the limit with 429, per client', () => {
    expect(guard.canActivate(ctx(proto.limited, '1.1.1.1'))).toBe(true);
    expect(guard.canActivate(ctx(proto.limited, '1.1.1.1'))).toBe(true);
    try {
      guard.canActivate(ctx(proto.limited, '1.1.1.1'));
      expect.unreachable();
    } catch (error) {
      expect((error as HttpException).getStatus()).toBe(429);
    }
    expect(guard.canActivate(ctx(proto.limited, '2.2.2.2'))).toBe(true);
  });

  it('ignores routes without @RateLimit', () => {
    for (let i = 0; i < 10; i += 1) expect(guard.canActivate(ctx(proto.open, '3.3.3.3'))).toBe(true);
  });
});
