import { describe, expect, it, vi } from 'vitest';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { sniffRecording } from '../speaking/recording-format.js';
import { RECORDINGS_DIR, SpeakingRecordingsService } from './speaking-recordings.service.js';

const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64)]);
const file = (buffer: Buffer) => ({ buffer, size: buffer.length }) as Express.Multer.File;
const snapshot = { sections: [
  { id: 1, skill: 'writing', questions: [{ id: 10, kind: 'open' }] },
  { id: 2, skill: 'speaking', questions: [{ id: 20, kind: 'open' }] },
] };

function service(rows: unknown[][], voice: Record<string, unknown> = { enabled: true }) {
  const query = vi.fn(async (_sql: string, _params?: unknown[]) => rows.shift());
  return { svc: new SpeakingRecordingsService({ query } as never, voice as never, { enabled: false } as never), query };
}

describe('SpeakingRecordingsService.transcribePending', () => {
  it('does nothing when ElevenLabs is not configured', async () => {
    const { svc, query } = service([], { enabled: false });
    await expect(svc.transcribePending(1)).resolves.toEqual({ done: 0, failed: 0 });
    expect(query).not.toHaveBeenCalled();
  });

  it('marks a recording failed (and keeps going) when its file cannot be transcribed', async () => {
    const transcribe = vi.fn(async () => 'hello');
    const { svc, query } = service([[{ questionId: 20, fileName: 'missing-file.webm', mime: 'audio/webm' }], [], []], { enabled: true, transcribe });
    await expect(svc.transcribePending(1)).resolves.toEqual({ done: 0, failed: 1 });
    expect(transcribe).not.toHaveBeenCalled();
    expect(String(query.mock.calls[1][0])).toContain("transcript_status = 'failed'");
  });
});

describe('sniffRecording', () => {
  it('recognises browser recording formats by their signature', () => {
    expect(sniffRecording(webm)?.ext).toBe('webm');
    expect(sniffRecording(Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom'), Buffer.alloc(8)]))?.ext).toBe('mp4');
    expect(sniffRecording(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(16)]))?.ext).toBe('ogg');
  });

  it('rejects images, PDFs and scripts', () => {
    expect(sniffRecording(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(16)]))).toBeNull();
    expect(sniffRecording(Buffer.from('%PDF-1.7 padding padding'))).toBeNull();
    expect(sniffRecording(Buffer.from('<script>alert(1)</script>'))).toBeNull();
  });
});

describe('SpeakingRecordingsService.save', () => {
  it('rejects a missing file and an unsupported format before touching the database', async () => {
    const { svc, query } = service([]);
    await expect(svc.save(1, 20, undefined)).rejects.toThrow('Audio yozuv yuborilmadi');
    await expect(svc.save(1, 20, file(Buffer.from('<script>alert(1)</script>')))).rejects.toThrow('formati');
    expect(query).not.toHaveBeenCalled();
  });

  it('refuses when the sitting is not in progress', async () => {
    const { svc } = service([[{ status: 'submitted', snapshot }]]);
    await expect(svc.save(1, 20, file(webm))).rejects.toThrow('Imtihon boşlanmagan');
  });

  it('refuses a question that is not a Speaking question', async () => {
    const { svc } = service([[{ status: 'in_progress', snapshot }]]);
    await expect(svc.save(1, 10, file(webm))).rejects.toThrow('oğzaki');
    const other = service([[{ status: 'in_progress', snapshot }]]);
    await expect(other.svc.save(1, 999, file(webm))).rejects.toThrow('oğzaki');
  });
});

describe('SpeakingRecordingsService.transcribePending with Gemini audio', () => {
  const snap = { sections: [{ id: 2, skill: 'speaking', title: 'Speaking', questions: [{ id: 20, kind: 'open', prompt: 'Describe your city.', points: 9 }] }] };
  const row = { questionId: 20, fileName: 'gemini-test-recording.webm', mime: 'audio/webm', snapshot: snap };

  async function withFile<T>(run: () => Promise<T>): Promise<T> {
    await mkdir(RECORDINGS_DIR, { recursive: true });
    await writeFile(join(RECORDINGS_DIR, row.fileName), webm);
    try { return await run(); } finally { await unlink(join(RECORDINGS_DIR, row.fileName)).catch(() => undefined); }
  }
  const build = (gemini: Record<string, unknown>, voice: Record<string, unknown>) => {
    const query = vi.fn(async (sql: string, _params?: unknown[]) => (sql.includes('SELECT') ? [row] : []));
    return { svc: new SpeakingRecordingsService({ query } as never, voice as never, gemini as never), query };
  };

  it('stores transcript, score and comment from one Gemini call and skips ElevenLabs', async () => {
    const analyze = vi.fn(async () => ({ transcript: 'I lives in Urgench.', score: 6, comment: 'Yaxshi.' }));
    const transcribe = vi.fn(async () => 'x');
    const { svc, query } = build({ enabled: true, analyze }, { enabled: true, transcribe });
    await expect(withFile(() => svc.transcribePending(1))).resolves.toEqual({ done: 1, failed: 0 });
    expect(analyze).toHaveBeenCalledWith(webm, 'audio/webm', { prompt: 'Describe your city.', points: 9 });
    expect(transcribe).not.toHaveBeenCalled();
    const update = query.mock.calls.find((call) => String(call[0]).includes('UPDATE'))!;
    expect(update[1]).toEqual([1, 20, 'I lives in Urgench.', 6, 'Yaxshi.']);
  });

  it('falls back to ElevenLabs (and clears any score) when Gemini fails', async () => {
    const analyze = vi.fn(async () => { throw new Error('status 400'); });
    const transcribe = vi.fn(async () => 'hello there');
    const { svc, query } = build({ enabled: true, analyze }, { enabled: true, transcribe });
    await expect(withFile(() => svc.transcribePending(1))).resolves.toEqual({ done: 1, failed: 0 });
    expect(transcribe).toHaveBeenCalledOnce();
    const update = query.mock.calls.find((call) => String(call[0]).includes('UPDATE'))!;
    expect(String(update[0])).toContain('ai_score = NULL');
    expect(update[1]).toEqual([1, 20, 'hello there']);
  });

  it('works with Gemini alone when ElevenLabs is not configured', async () => {
    const analyze = vi.fn(async () => ({ transcript: 'hi', score: 3, comment: '' }));
    const { svc } = build({ enabled: true, analyze }, { enabled: false });
    await expect(withFile(() => svc.transcribePending(1))).resolves.toEqual({ done: 1, failed: 0 });
  });
});
