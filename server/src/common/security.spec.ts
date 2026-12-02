import { describe, expect, it, vi } from 'vitest';
import { assertSecureConfig } from './security.js';

const good = 'a'.repeat(64);

describe('assertSecureConfig', () => {
  it('accepts a long random secret', () => {
    expect(() => assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'production', CORS_ORIGIN: 'https://x.uz', DB_PASSWORD: 'x' }, vi.fn())).not.toThrow();
  });

  it('rejects a missing or short secret in every environment', () => {
    expect(() => assertSecureConfig({ NODE_ENV: 'development' }, vi.fn())).toThrow(/32/);
    expect(() => assertSecureConfig({ JWT_SECRET: 'short', NODE_ENV: 'development' }, vi.fn())).toThrow(/32/);
  });

  it('requires CORS_ORIGIN and DB_PASSWORD in production', () => {
    expect(() => assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'production', DB_PASSWORD: 'x' }, vi.fn())).toThrow(/CORS_ORIGIN/);
    expect(() => assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'production', CORS_ORIGIN: 'https://x.uz' }, vi.fn())).toThrow(/DB_PASSWORD/);
  });

  it('does not require them in development', () => {
    expect(() => assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'development' }, vi.fn())).not.toThrow();
  });

  it('warns about a missing TRUST_PROXY and an open Swagger in production', () => {
    const warn = vi.fn();
    assertSecureConfig({ JWT_SECRET: good, NODE_ENV: 'production', CORS_ORIGIN: 'https://x.uz', DB_PASSWORD: 'x', SWAGGER_ENABLED: 'true' }, warn);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('TRUST_PROXY'));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Swagger'));
  });
});
