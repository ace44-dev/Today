import { describe, expect, it, vi } from 'vitest';
import { ExamPapersService } from './exam-papers.service.js';

function setup(options: { enabled: boolean; prompts: string[]; speak?: (text: string) => Promise<Buffer> }) {
  const query = vi.fn(async (sql: string, _params?: unknown[]) => (sql.includes('SELECT DISTINCT') ? options.prompts.map((prompt) => ({ prompt })) : []));
  const speak = vi.fn(options.speak ?? (async () => Buffer.from('mp3')));
  const voice = { enabled: options.enabled, voiceId: 'voice-1', speak };
  const uploads = { saveGeneratedMp3: vi.fn(async () => '/uploads/a.mp3') };
  const svc = new ExamPapersService({ query } as never, {} as never, voice as never, uploads as never);
  return { svc, query, speak, uploads };
}

describe('ensureSpeakingAudio', () => {
  it('does nothing when the ElevenLabs key is not configured', async () => {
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
