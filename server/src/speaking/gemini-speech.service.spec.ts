import { afterEach, describe, expect, it, vi } from 'vitest';
import { GeminiSpeechService, pcmToWav } from './gemini-speech.service.js';

const make = (env: Record<string, string>) => {
  const service = new GeminiSpeechService({ get: (name: string) => env[name] } as never);
  (service as unknown as { retryDelayMs: number }).retryDelayMs = 0;
  return service;
};
const pcm = Buffer.alloc(480, 1);
const audioReply = (mime = 'audio/L16;codec=pcm;rate=24000') => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inlineData: { mimeType: mime, data: pcm.toString('base64') } }] } }] }), { status: 200 });

afterEach(() => vi.restoreAllMocks());

describe('pcmToWav', () => {
  it('writes a valid 16-bit mono WAV header around the PCM data', () => {
    const wav = pcmToWav(pcm, 24000);
    expect(wav.subarray(0, 4).toString('latin1')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('latin1')).toBe('WAVE');
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt16LE(34)).toBe(16);
    expect(wav.readUInt32LE(40)).toBe(pcm.length);
    expect(wav.length).toBe(44 + pcm.length);
    expect(wav.readUInt32LE(4)).toBe(36 + pcm.length);
  });
});

describe('GeminiSpeechService', () => {
  it('is enabled only with a key and not switched off', () => {
    expect(make({}).enabled).toBe(false);
    expect(make({ GEMINI_API_KEY: 'k' }).enabled).toBe(true);
    expect(make({ GEMINI_API_KEY: 'k', AI_SPEAKING_TTS: 'off' }).enabled).toBe(false);
  });

  it('asks for AUDIO with the configured voice and model and returns a WAV at the reported sample rate', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(audioReply('audio/L16;codec=pcm;rate=16000'));
    const wav = await make({ GEMINI_API_KEY: 'k', GEMINI_TTS_VOICE: 'Puck', AI_MODEL_GEMINI_TTS: 'tts-x' }).speak('Tell me about your hometown.');
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('/models/tts-x:generateContent');
    const body = JSON.parse(init.body as string);
    expect(body.generationConfig.responseModalities).toEqual(['AUDIO']);
    expect(body.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName).toBe('Puck');
    expect(body.contents[0].parts[0].text).toContain('Tell me about your hometown.');
    expect(wav.readUInt32LE(24)).toBe(16000);
    expect(wav.subarray(44).equals(pcm)).toBe(true);
  });

  it('retries a 5xx once but not a client error, and rejects an empty reply or empty text', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('busy', { status: 503 })).mockResolvedValueOnce(audioReply());
    await expect(make({ GEMINI_API_KEY: 'k' }).speak('Hello')).resolves.toBeInstanceOf(Buffer);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockReset().mockResolvedValue(new Response('no', { status: 403 }));
    await expect(make({ GEMINI_API_KEY: 'k' }).speak('Hello')).rejects.toThrow('status 403');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockReset().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'sorry' }] } }] }), { status: 200 }));
    await expect(make({ GEMINI_API_KEY: 'k' }).speak('Hello')).rejects.toThrow('audio yöq');
    await expect(make({ GEMINI_API_KEY: 'k' }).speak('   ')).rejects.toThrow();
  });
});
