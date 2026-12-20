import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiChatService, AiUnavailableError, isJsonObject } from './ai-chat.service.js';

const make = (env: Record<string, string>) => {
  const service = new AiChatService({ get: (name: string) => env[name] } as never);
  (service as unknown as { retryDelayMs: number }).retryDelayMs = 0;
  return service;
};
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
const req = { system: 's', user: 'u', maxTokens: 100, timeoutMs: 5000 };
const urlOf = (call: unknown[]) => String(call[0]);

afterEach(() => vi.restoreAllMocks());

describe('AiChatService', () => {
  it('is not configured without any key and refuses to chat', async () => {
    const service = make({});
    expect(service.isConfigured()).toBe(false);
    await expect(service.chat(req)).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('uses only providers that have a key, DeepSeek first by default', () => {
    expect(make({ DEEPSEEK_API_KEY: 'a' }).providerNames()).toEqual(['deepseek:deepseek-chat']);
    expect(make({ DEEPSEEK_API_KEY: 'a', GEMINI_API_KEY: 'b' }).providerNames().map((name) => name.split(':')[0])).toEqual(['deepseek', 'gemini']);
    expect(make({ GEMINI_API_KEY: 'b' }).providerNames().map((name) => name.split(':')[0])).toEqual(['gemini']);
  });

  it('respects AI_PROVIDERS order and model overrides, ignoring unknown names', () => {
    const service = make({ AI_PROVIDERS: 'gemini, nope, deepseek', DEEPSEEK_API_KEY: 'a', GEMINI_API_KEY: 'b', AI_MODEL_GEMINI: 'gemini-x' });
    expect(service.providerNames()).toEqual(['gemini:gemini-x', 'deepseek:deepseek-chat']);
  });

  it('falls over to the backup provider when the first keeps failing', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('deepseek') ? new Response('busy', { status: 503 }) : reply('{"ok":true}'));
    const content = await make({ DEEPSEEK_API_KEY: 'a', GEMINI_API_KEY: 'b' }).chat(req);
    expect(content).toBe('{"ok":true}');
    const urls = fetchSpy.mock.calls.map(urlOf);
    expect(urls.filter((url) => url.includes('deepseek'))).toHaveLength(2); // 2 urinish, keyin zaxira
    expect(urls.filter((url) => url.includes('generativelanguage'))).toHaveLength(1);
  });

  it('moves on at once (no retry) when the first provider rejects the key', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('deepseek') ? new Response('no', { status: 401 }) : reply('{"ok":true}'));
    await make({ DEEPSEEK_API_KEY: 'a', GEMINI_API_KEY: 'b' }).chat(req);
    expect(fetchSpy.mock.calls.map(urlOf).filter((url) => url.includes('deepseek'))).toHaveLength(1);
  });

  it('treats a reply that fails the accept check as a failure and tries the backup', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      String(url).includes('deepseek') ? reply('not json') : reply('{"a":1}'));
    expect(await make({ DEEPSEEK_API_KEY: 'a', GEMINI_API_KEY: 'b' }).chat({ ...req, accept: isJsonObject })).toBe('{"a":1}');
  });

  it('throws AiUnavailableError when every provider fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
    await expect(make({ DEEPSEEK_API_KEY: 'a', GEMINI_API_KEY: 'b' }).chat(req)).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('gives reasoning models extra token headroom and sends the configured model', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(reply('{"a":1}'));
    await make({ AI_PROVIDERS: 'gemini', GEMINI_API_KEY: 'b', AI_MODEL_GEMINI: 'gem-test' }).chat(req);
    const body = JSON.parse((fetchSpy.mock.calls[0][1] as RequestInit).body as string);
    expect(body.model).toBe('gem-test');
    expect(body.max_tokens).toBe(2100);
    expect((fetchSpy.mock.calls[0][1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer b' });
  });
});

describe('isJsonObject', () => {
  it('accepts only JSON objects', () => {
    expect(isJsonObject('{"a":1}')).toBe(true);
    expect(isJsonObject('[1]')).toBe(false);
    expect(isJsonObject('null')).toBe(false);
    expect(isJsonObject('text')).toBe(false);
  });
});
