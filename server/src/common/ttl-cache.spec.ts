import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TtlCache } from './ttl-cache.js';

describe('TtlCache', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('muddat ichida qayta hisoblamaydi, o\'tgach qayta hisoblaydi', async () => {
    const cache = new TtlCache<number>(1000);
    const load = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    expect(await cache.get('k', load)).toBe(1);
    expect(await cache.get('k', load)).toBe(1);
    vi.advanceTimersByTime(1001);
    expect(await cache.get('k', load)).toBe(2);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('bir vaqtdagi bir xil so\'rovlar bitta hisoblashga birlashadi', async () => {
    const cache = new TtlCache<number>(1000);
    const load = vi.fn().mockResolvedValue(7);
    const all = await Promise.all([cache.get('k', load), cache.get('k', load), cache.get('k', load)]);
    expect(all).toEqual([7, 7, 7]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('xato keshlanmaydi', async () => {
    const cache = new TtlCache<number>(1000);
    const load = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(5);
    await expect(cache.get('k', load)).rejects.toThrow('x');
    expect(await cache.get('k', load)).toBe(5);
  });

  it('kalitlar alohida, hajm cheklangan', async () => {
    const cache = new TtlCache<string>(1000, 2);
    const load = (v: string) => vi.fn().mockResolvedValue(v);
    expect(await cache.get('a', load('A'))).toBe('A');
    expect(await cache.get('b', load('B'))).toBe('B');
    expect(await cache.get('c', load('C'))).toBe('C');
    // 'a' siqib chiqarilgan, qayta yuklanadi
    const again = load('A2');
    expect(await cache.get('a', again)).toBe('A2');
  });
});
