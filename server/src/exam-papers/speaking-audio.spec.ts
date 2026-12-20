import { describe, expect, it, vi } from 'vitest';
import { ExamPapersService } from './exam-papers.service.js';

function setup(options: { enabled: boolean; prompts: string[]; speak?: (text: string) => Promise<Buffer>; gemini?: { enabled: boolean; speak?: (text: string) => Promise<Buffer> } }) {
  const query = vi.fn(async (sql: string, _params?: unknown[]) => (sql.includes('SELECT DISTINCT') ? options.prompts.map((prompt) => ({ prompt })) : []));
  const speak = vi.fn(options.speak ?? (async () => Buffer.from('mp3')));
  const voice = { enabled: options.enabled, voiceId: 'voice-1', speak };
  const uploads = { saveGeneratedMp3: vi.fn(async () => '/uploads/a.mp3'), saveGeneratedWav: vi.fn(async () => '/uploads/g.wav') };
  const geminiSpeak = vi.fn(options.gemini?.speak ?? (async () => Buffer.from('wav')));
  const gemini = { enabled: options.gemini?.enabled ?? false, voiceLabel: 'gemini:Kore', speak: geminiSpeak };
  const svc = new ExamPapersService({ query } as never, {} as never, voice as never, uploads as never, gemini as never);
  return { svc, query, speak, uploads, geminiSpeak };
}

describe('ensureSpeakingAudio', () => {
  it('does nothing when neither Gemini nor ElevenLabs is configured', async () => {
    const { svc, query, speak } = setup({ enabled: false, prompts: ['Tell me about your hometown.'] });
    await expect(svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 0, failed: 0, skipped: true });
    expect(query).not.toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
  });

  it('generates audio once per missing prompt and stores it by prompt hash', async () => {
    const { svc, query, speak, uploads } = setup({ enabled: true, prompts: ['Q1', 'Q2'] });
    await expect(svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 2, failed: 0, skipped: false });
    expect(speak).toHaveBeenCalledTimes(2);
    expect(uploads.saveGeneratedMp3).toHaveBeenCalledTimes(2);
    const inserts = query.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO speaking_prompt_audio'));
    expect(inserts).toHaveLength(2);
    expect(inserts[0][1]).toEqual(['Q1', '/uploads/a.mp3', 'voice-1']);
  });

  it('keeps going when one prompt fails and reports it', async () => {
    let call = 0;
    const { svc } = setup({ enabled: true, prompts: ['Q1', 'Q2', 'Q3'], speak: async () => { call += 1; if (call === 2) throw new Error('boom'); return Buffer.from('mp3'); } });
    await expect(svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 2, failed: 1, skipped: false });
  });
});

describe('ensureSpeakingAudio with Gemini voice', () => {
  it('uses Gemini first and stores a WAV with the gemini voice label', async () => {
    const { svc, query, speak, geminiSpeak, uploads } = setup({ enabled: true, prompts: ['Q1'], gemini: { enabled: true } });
    await expect(svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 1, failed: 0, skipped: false });
    expect(geminiSpeak).toHaveBeenCalledWith('Q1');
    expect(speak).not.toHaveBeenCalled();
    expect(uploads.saveGeneratedWav).toHaveBeenCalledOnce();
    const insert = query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO speaking_prompt_audio'))!;
    expect(insert[1]).toEqual(['Q1', '/uploads/g.wav', 'gemini:Kore']);
  });

  it('falls back to ElevenLabs (MP3) when Gemini fails', async () => {
    const { svc, query, speak } = setup({ enabled: true, prompts: ['Q1'], gemini: { enabled: true, speak: async () => { throw new Error('status 429'); } } });
    await expect(svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 1, failed: 0, skipped: false });
    expect(speak).toHaveBeenCalledOnce();
    const insert = query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO speaking_prompt_audio'))!;
    expect(insert[1]).toEqual(['Q1', '/uploads/a.mp3', 'voice-1']);
  });

  it('works with Gemini alone, and counts a failure when it breaks and there is no backup', async () => {
    const ok = setup({ enabled: false, prompts: ['Q1'], gemini: { enabled: true } });
    await expect(ok.svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 1, failed: 0, skipped: false });
    const bad = setup({ enabled: false, prompts: ['Q1'], gemini: { enabled: true, speak: async () => { throw new Error('boom'); } } });
    await expect(bad.svc.ensureSpeakingAudio(1)).resolves.toEqual({ generated: 0, failed: 1, skipped: false });
  });
});
