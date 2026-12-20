import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiAudioService, parseSpoken } from './gemini-audio.service.js';

const make = (env: Record<string, string>) => {
  const service = new GeminiAudioService({ get: (name: string) => env[name] } as never);
  (service as unknown as { retryDelayMs: number }).retryDelayMs = 0;
  return service;
};
const reply = (text: string) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const good = JSON.stringify({ transcript: ' I lives in Urgench. ', score: 6.4, comment: 'Yaxshi.' });
const task = { prompt: 'Describe your city.', points: 9 };
const audio = Buffer.from('audio-bytes');

afterEach(() => vi.restoreAllMocks());

describe('GeminiAudioService', () => {
  it('is enabled only with a key and not switched off', () => {
    expect(make({}).enabled).toBe(false);
    expect(make({ GEMINI_API_KEY: 'k' }).enabled).toBe(true);
    expect(make({ GEMINI_API_KEY: 'k', AI_SPEAKING_AUDIO: 'off' }).enabled).toBe(false);
  });

  it('sends the audio inline with the task, asks for JSON and returns a clamped score and a verbatim transcript', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply(good));
    const result = await make({ GEMINI_API_KEY: 'k', AI_MODEL_GEMINI_AUDIO: 'gem-x' }).analyze(audio, 'audio/webm', task);
    expect(result).toEqual({ transcript: 'I lives in Urgench.', score: 6, comment: 'Yaxshi.' });
    const [url, init] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/models/gem-x:generateContent');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe('k');
    const body = JSON.parse(init.body as string);
    expect(body.contents[0].parts[0].inline_data).toEqual({ mime_type: 'audio/webm', data: audio.toString('base64') });
    expect(body.contents[0].parts[1].text).toContain('MAX: 9');
    expect(body.contents[0].parts[1].text).toContain('Describe your city.');
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.systemInstruction.parts[0].text).toContain('NEVER correct');
  });

  it('retries a 5xx once, but not a client error', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('busy', { status: 503 })).mockResolvedValueOnce(reply(good));
    expect((await make({ GEMINI_API_KEY: 'k' }).analyze(audio, 'audio/webm', task)).score).toBe(6);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockReset().mockResolvedValue(new Response('bad audio', { status: 400 }));
    await expect(make({ GEMINI_API_KEY: 'k' }).analyze(audio, 'audio/webm', task)).rejects.toThrow('status 400');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('rejects a recording too large to send inline without calling the API', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    await expect(make({ GEMINI_API_KEY: 'k' }).analyze(Buffer.alloc(14 * 1024 * 1024), 'audio/webm', task)).rejects.toThrow('katta');
    expect(spy).not.toHaveBeenCalled();
  });

  it('fails (so the caller can fall back) on a non-JSON or score-less reply', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply('sorry'));
    await expect(make({ GEMINI_API_KEY: 'k' }).analyze(audio, 'audio/webm', task)).rejects.toThrow();
  });
});

describe('parseSpoken', () => {
  it('clamps the score to 0..points and requires a transcript', () => {
    expect(parseSpoken('{"transcript":"a","score":40,"comment":""}', 9).score).toBe(9);
    expect(parseSpoken('{"transcript":"","score":-2}', 9)).toEqual({ transcript: '', score: 0, comment: '' });
    expect(() => parseSpoken('{"score":5}', 9)).toThrow();
    expect(() => parseSpoken('{"transcript":"a","score":"x"}', 9)).toThrow();
  });
});
