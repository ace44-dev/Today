import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { ElevenLabsService } from './elevenlabs.service.js';

const KEY = 'sk_test_secret_value_123';
const service = (values: Record<string, string | undefined> = { ELEVENLABS_API_KEY: KEY }) => {
  const svc = new ElevenLabsService({ get: (name: string) => values[name] } as never);
  (svc as unknown as { retryDelayMs: number }).retryDelayMs = 0; // testlarda kutmaymiz
  return svc;
};
const mp3 = () => new Response(Buffer.from('ID3-audio'), { status: 200 });
const error = (status: number, detail?: Record<string, string>) => new Response(JSON.stringify(detail ? { detail } : {}), { status });

afterEach(() => vi.restoreAllMocks());

describe('ElevenLabsService', () => {
  it('is disabled without a key and refuses to call the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const svc = service({});
    expect(svc.enabled).toBe(false);
    await expect(svc.speak('Hello')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns the audio bytes and sends the key only in the header', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(mp3());
    const audio = await service().speak('Tell me about your hometown.');
    expect(audio.toString()).toBe('ID3-audio');
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain(KEY);
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe(KEY);
    expect(String(init.body)).not.toContain(KEY);
  });

  it('retries a transient 429/5xx or network failure and then succeeds', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(error(503))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(mp3());
    await expect(service().speak('Hello')).resolves.toBeInstanceOf(Buffer);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('gives up after three attempts', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(error(429));
    await expect(service().speak('Hello')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('does not retry a client error and logs its code but never the key', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(error(401, { status: 'invalid_api_key', message: `bad key ${KEY}` }));
    const svc = service();
    const warn = vi.spyOn((svc as unknown as { logger: { warn: (m: string) => void } }).logger, 'warn').mockImplementation(() => undefined);
    await expect(svc.speak('Hello')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('status 401 invalid_api_key'));
    expect(String(warn.mock.calls[0][0])).not.toContain(KEY);
  });

  it('transcribes audio to text and retries a transient failure', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(error(502))
      .mockResolvedValueOnce(new Response(JSON.stringify({ text: '  I live in Tashkent.  ' }), { status: 200 }));
    await expect(service().transcribe(Buffer.from('webm-bytes'), 'audio/webm')).resolves.toBe('I live in Tashkent.');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('refuses an empty recording without calling the API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await expect(service().transcribe(Buffer.alloc(0), 'audio/webm')).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
