import { describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableException } from '@nestjs/common';
import { AiChatService } from '../ai/ai-chat.service.js';
import { ExamAiGraderService, parseSuggestion } from './exam-ai-grader.service.js';

const item = { questionId: 7, points: 9 };

/** Faqat DeepSeek kaliti bor sozlama: bitta provayder. */
const ai = (env: Record<string, string> = { DEEPSEEK_API_KEY: 'key' }) => new AiChatService({ get: (name: string) => env[name] } as never);

describe('parseSuggestion', () => {
  it('rounds and keeps the score within 0..points', () => {
    expect(parseSuggestion(item, '{"score": 6.6, "comment": "Yaxshi."}')).toEqual({ questionId: 7, score: 7, comment: 'Yaxshi.' });
    expect(parseSuggestion(item, '{"score": 40, "comment": ""}').score).toBe(9);
    expect(parseSuggestion(item, '{"score": -3, "comment": ""}').score).toBe(0);
  });

  it('accepts a numeric string and trims long comments', () => {
    const result = parseSuggestion(item, JSON.stringify({ score: '5', comment: ` ${'a'.repeat(400)} ` }));
    expect(result.score).toBe(5);
    expect(result.comment).toHaveLength(240);
  });

  it('returns no score for broken or score-less AI replies', () => {
    expect(parseSuggestion(item, 'not json').score).toBeNull();
    expect(parseSuggestion(item, '{"comment": "x"}').score).toBeNull();
    expect(parseSuggestion(item, '{"score": "abc"}').score).toBeNull();
  });
});

describe('ExamAiGraderService', () => {
  const input = (answer: string) => ({ questionId: 1, sectionTitle: 'Writing', prompt: 'Describe your city.', points: 9, answer });

  it('gives 0 to an empty answer without calling the AI', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const service = new ExamAiGraderService(ai());
    expect(await service.suggest([input('   ')])).toEqual([{ questionId: 1, score: 0, comment: 'Javob yozilmagan.' }]);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('refuses when the AI key is not configured', async () => {
    const service = new ExamAiGraderService(ai({}));
    await expect(service.suggest([input('text')])).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('sends the task and answer but never a student name, and returns the clamped score', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"score": 6, "comment": "O\'rtacha."}' } }] }), { status: 200 }),
    );
    const service = new ExamAiGraderService(ai());
    const [result] = await service.suggest([input('My city is big.')]);
    expect(result).toEqual({ questionId: 1, score: 6, comment: 'O\'rtacha.' });
    const body = JSON.parse((fetchSpy.mock.calls[0][1] as RequestInit).body as string);
    expect(body.messages[1].content).toContain('MAX: 9');
    expect(body.messages[1].content).toContain('My city is big.');
    fetchSpy.mockRestore();
  });

  /** Tez sinash uchun qayta urinish oldidan kutishni o'chiramiz. */
  const quick = () => {
    const chat = ai();
    (chat as unknown as { retryDelayMs: number }).retryDelayMs = 0;
    return new ExamAiGraderService(chat);
  };
  const ok = () => new Response(JSON.stringify({ choices: [{ message: { content: '{"score": 5, "comment": "Yaxshi."}' } }] }), { status: 200 });

  it('fails clearly when the AI is unreachable for every answer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network'));
    await expect(quick().suggest([input('text')])).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).toHaveBeenCalledTimes(3); // ikki marta qayta urinildi
    fetchSpy.mockRestore();
  });

  it('survives two network failures in a row and grades on the third attempt', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('fetch failed')).mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(ok());
    expect((await quick().suggest([input('text')]))[0].score).toBe(5);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    fetchSpy.mockRestore();
  });

  it('retries once after a network error and still grades the answer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(ok());
    expect(await quick().suggest([input('text')])).toEqual([{ questionId: 1, score: 5, comment: 'Yaxshi.' }]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    fetchSpy.mockRestore();
  });

  it('retries once on a 5xx or 429 reply', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('busy', { status: 503 })).mockResolvedValueOnce(ok());
    expect((await quick().suggest([input('text')]))[0].score).toBe(5);
    fetchSpy.mockRestore();
  });

  it('does not retry a client error such as a wrong API key', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('no', { status: 401 }));
    await expect(quick().suggest([input('text')])).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });
});
