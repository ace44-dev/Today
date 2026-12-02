import { describe, expect, it, vi } from 'vitest';
import { assertSecureConfig } from './security.js';

const good = 'a'.repeat(64);

describe('assertSecureConfig', () => {
  it('accepts a long random secret', () => {
    expect(() => assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'production', CORS_ORIGIN: 'https://x.uz' }, vi.fn())).not.toThrow();
  });

  it('rejects a missing or short secret in every environment', () => {
    expect(() => assertSecureConfig({ NODE_ENV: 'development' }, vi.fn())).toThrow(/32/);
    expect(() => assertSecureConfig({ JWT_SECRET: 'short', NODE_ENV: 'development' }, vi.fn())).toThrow(/32/);
  });

  it('warns about missing CORS_ORIGIN in production', () => {
    const warn = vi.fn();
    assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'production' }, warn);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('CORS_ORIGIN'));
  });
});
