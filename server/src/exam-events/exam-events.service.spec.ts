import { describe, expect, it, vi } from 'vitest';
import * as bcrypt from 'bcryptjs';
import { ExamEventsService, MAX_VIOLATIONS } from './exam-events.service.js';

/** DataSource o'rniga: har `query` chaqiruvi navbatdagi javobni qaytaradi. */
function service(replies: unknown[]) {
  const query = vi.fn(async () => replies.shift());
  const dataSource = { query, transaction: async (run: (manager: { query: typeof query }) => unknown) => run({ query }) };
  return { svc: new ExamEventsService(dataSource as never, {} as never, {} as never, { transcribePending: vi.fn(async () => ({ done: 0, failed: 0 })) } as never), query };
}

describe('recordViolation', () => {
  it('counts the exit and keeps the sitting going before the limit', async () => {
    const { svc } = service([[{ violations: 1 }]]);
    await expect(svc.recordViolation(7, {})).resolves.toEqual({ violations: 1, kicked: false, remaining: MAX_VIOLATIONS - 1 });
  });

  it('kicks the student on the last warning and submits what was written', async () => {
    const { svc } = service([[{ violations: MAX_VIOLATIONS }]]);
    const submit = vi.spyOn(svc, 'submit').mockResolvedValue({ saved: true, score: 0, maxScore: 0, ended: 'kicked' });
    const result = await svc.recordViolation(7, { answers: { 1: 2 } });
    expect(result).toEqual({ violations: MAX_VIOLATIONS, kicked: true, remaining: 0 });
    expect(submit).toHaveBeenCalledWith(7, { answers: { 1: 2 } }, 'kicked');
  });

  it('rejects a sitting that is not in progress', async () => {
    const { svc } = service([[]]);
    await expect(svc.recordViolation(7, {})).rejects.toThrow('Imtihon boşlanmagan');
  });
});

describe('autoGrade', () => {
  it('stores AI scores as suggestions and marks the sitting done, without touching manual scores', async () => {
    const { svc, query } = service([undefined]);
    vi.spyOn(svc, 'suggestGrades').mockResolvedValue({ suggestions: [{ questionId: 5, score: 7, comment: 'yaxshi' }] });
    await svc.autoGrade(3);
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] as unknown as [string, unknown[]];
    expect(sql).toContain('ai_scores');
    expect(sql).not.toContain('manual_scores');
    expect(params).toEqual([3, JSON.stringify({ '5': { score: 7, comment: 'yaxshi' } }), 'done']);
  });

  it('marks the sitting failed when the AI gave no score for any answer', async () => {
    const { svc, query } = service([undefined]);
    vi.spyOn(svc, 'suggestGrades').mockResolvedValue({ suggestions: [{ questionId: 5, score: null, comment: 'x' }] });
    await svc.autoGrade(3);
    expect((query.mock.calls[0] as unknown as [string, unknown[]])[1][2]).toBe('failed');
  });

  it('marks the sitting failed instead of throwing when the AI service is unavailable', async () => {
    const { svc, query } = service([undefined]);
    vi.spyOn(svc, 'suggestGrades').mockRejectedValue(new Error('AI sozlanmagan'));
    await expect(svc.autoGrade(3)).resolves.toBeUndefined();
    expect((query.mock.calls[0] as unknown as [string])[0]).toContain("ai_status = 'failed'");
  });
});

describe('suggestGrades', () => {
  const sheet = (items: unknown[]) => ({ fullName: 'A', title: 'T', score: 0, maxScore: 0, needsGrading: true, aiStatus: null, items });
  const item = (over: Record<string, unknown>) => ({ questionId: 1, sectionTitle: 'S', oral: false, prompt: 'p', imageUrl: null, points: 9, answer: 'text', words: 1, score: null, ai: null, hasRecording: false, transcriptStatus: null, ...over });

  it('transcribes recordings first, then grades written answers and transcribed speaking answers only', async () => {
    const aiGrader = { suggest: vi.fn(async () => []) };
    const recordings = { transcribePending: vi.fn(async () => ({ done: 1, failed: 0 })), audioScores: vi.fn(async () => new Map()) };
    const svc = new ExamEventsService({} as never, {} as never, aiGrader as never, recordings as never);
    vi.spyOn(svc, 'getSittingAnswers').mockResolvedValue(sheet([
      item({ questionId: 1 }),
      item({ questionId: 2, oral: true, answer: 'I live in Tashkent.', hasRecording: true, transcriptStatus: 'done' }),
      item({ questionId: 3, oral: true, answer: '', hasRecording: false }),
      item({ questionId: 4, oral: true, answer: '', hasRecording: true, transcriptStatus: 'failed' }),
    ]) as never);
    await svc.suggestGrades(5);
    expect(recordings.transcribePending).toHaveBeenCalledWith(5);
    const sent = (aiGrader.suggest.mock.calls[0] as unknown as [{ questionId: number; speaking: boolean }[]])[0];
    expect(sent.map((entry) => [entry.questionId, entry.speaking])).toEqual([[1, false], [2, true]]);
  });

  it('still grades written answers when transcription throws', async () => {
    const aiGrader = { suggest: vi.fn(async () => []) };
    const recordings = { transcribePending: vi.fn(async () => { throw new Error('stt down'); }), audioScores: vi.fn(async () => new Map()) };
    const svc = new ExamEventsService({} as never, {} as never, aiGrader as never, recordings as never);
    vi.spyOn(svc, 'getSittingAnswers').mockResolvedValue(sheet([item({ questionId: 1 })]) as never);
    await expect(svc.suggestGrades(5)).resolves.toEqual({ suggestions: [] });
    expect(aiGrader.suggest).toHaveBeenCalledTimes(1);
  });
});

describe('suggestGrades with audio scores', () => {
  const sheet = (items: unknown[]) => ({ fullName: 'A', title: 'T', score: 0, maxScore: 0, needsGrading: true, aiStatus: null, items });
  const item = (over: Record<string, unknown>) => ({ questionId: 1, sectionTitle: 'S', oral: false, prompt: 'p', imageUrl: null, points: 9, answer: 'text', words: 1, score: null, ai: null, hasRecording: false, transcriptStatus: null, ...over });

  it('uses the stored one-call audio score for Speaking and sends only the rest to the text grader', async () => {
    const aiGrader = { suggest: vi.fn(async () => [{ questionId: 1, score: 5, comment: 'yozma' }]) };
    const recordings = { transcribePending: vi.fn(async () => ({ done: 2, failed: 0 })), audioScores: vi.fn(async () => new Map([[2, { score: 7, comment: 'audio' }]])) };
    const svc = new ExamEventsService({} as never, {} as never, aiGrader as never, recordings as never);
    vi.spyOn(svc, 'getSittingAnswers').mockResolvedValue(sheet([
      item({ questionId: 1 }),
      item({ questionId: 2, oral: true, answer: 'I live in Tashkent.', hasRecording: true, transcriptStatus: 'done' }),
      item({ questionId: 3, oral: true, answer: 'I like tea.', hasRecording: true, transcriptStatus: 'done' }),
    ]) as never);
    const result = await svc.suggestGrades(5);
    const sent = (aiGrader.suggest.mock.calls[0] as unknown as [{ questionId: number }[]])[0];
    expect(sent.map((entry) => entry.questionId)).toEqual([1, 3]); // 2-savol audio orqali baholangan, qayta yuborilmaydi
    expect(result.suggestions).toEqual([{ questionId: 1, score: 5, comment: 'yozma' }, { questionId: 2, score: 7, comment: 'audio' }]);
  });

  it('does not call the text grader at all when every answer was graded from audio', async () => {
    const aiGrader = { suggest: vi.fn(async () => []) };
    const recordings = { transcribePending: vi.fn(async () => ({ done: 1, failed: 0 })), audioScores: vi.fn(async () => new Map([[2, { score: 4, comment: '' }]])) };
    const svc = new ExamEventsService({} as never, {} as never, aiGrader as never, recordings as never);
    vi.spyOn(svc, 'getSittingAnswers').mockResolvedValue(sheet([item({ questionId: 2, oral: true, hasRecording: true, transcriptStatus: 'done' })]) as never);
    await expect(svc.suggestGrades(5)).resolves.toEqual({ suggestions: [{ questionId: 2, score: 4, comment: '' }] });
    expect(aiGrader.suggest).not.toHaveBeenCalled();
  });
});

describe('studentLogin', () => {
  const wrong = { accessCode: 'im-abc12', password: 'xato' };

  it('does not tell whether the code or the password was wrong', async () => {
    const passwordHash = await bcrypt.hash('togri', 4);
    const known = service([[{ id: 1, passwordHash }]]);
    const unknown = service([[]]);
    await expect(known.svc.studentLogin(1, wrong)).rejects.toThrow('Kod yoki parol notöğri.');
    await expect(unknown.svc.studentLogin(1, wrong)).rejects.toThrow('Kod yoki parol notöğri.');
  });

  it('locks the code on the sixth failure with the wait in seconds, even for the right password', async () => {
    const passwordHash = await bcrypt.hash('togri', 4);
    const replies = Array.from({ length: 10 }, () => [{ id: 1, passwordHash }]);
    const { svc } = service(replies);
    for (let i = 0; i < 5; i += 1) await expect(svc.studentLogin(1, wrong)).rejects.toThrow('Kod yoki parol notöğri.');
    const sixth = await svc.studentLogin(1, wrong).catch((error) => error);
    expect(sixth.getStatus()).toBe(429);
    expect(sixth.getResponse()).toMatchObject({ retryAfterSec: 300, message: expect.stringContaining('5 daqiqadan keyin') });
    await expect(svc.studentLogin(1, { accessCode: 'IM-ABC12', password: 'togri' })).rejects.toThrow('Ko\'p marta xato');
  });

  it('refuses an exam that closed after the right login', async () => {
    const passwordHash = await bcrypt.hash('togri', 4);
    const { svc } = service([[{ id: 1, passwordHash }], [{ id: 1, studentId: null, sittingId: null, filialId: 1, kind: 'imtihon' }], [], []]);
    await expect(svc.studentLogin(1, { accessCode: 'IM-ZZZ99', password: 'togri' })).rejects.toThrow('Bugun sizga imtihon tayinlanmagan');
  });

  it('tells the student when the exam is in another filial', async () => {
    const passwordHash = await bcrypt.hash('togri', 4);
    const { svc } = service([[{ id: 1, passwordHash }], [{ id: 1, studentId: null, sittingId: null, filialId: 1, kind: 'qabul' }], [], [{ name: 'Shovot' }]]);
    await expect(svc.studentLogin(1, { accessCode: 'TD-ABCDE', password: 'togri' })).rejects.toThrow('Shovot filialida');
  });

  it('puts the student on the tablet from the exam login alone', async () => {
    const passwordHash = await bcrypt.hash('togri', 4);
    const { svc, query } = service([
      [{ id: 4, passwordHash }],
      [{ id: 2, studentId: null, sittingId: null, filialId: 1, kind: 'imtihon' }],
      [{ id: 4, status: 'waiting', studentId: 'stu-1', tabletId: null, title: 'Oraliq', fullName: 'Ali Valiyev' }],
      [],
    ]);
    await expect(svc.studentLogin(2, { accessCode: 'im-k7m2x', password: 'togri' })).resolves.toEqual({ sittingId: 4, studentName: 'Ali Valiyev' });
    expect((query.mock.calls[0] as unknown[])[1]).toEqual(['IM-K7M2X']);
  });
});

const scope = { ids: [1], allowed: [1], all: true, writeId: 1 };

describe('startEntrance', () => {
  const dto = { paperId: 5, studentId: '2b4c61e2-aeb7-4149-a283-551c0ce815b0' };
  const paper = (patch: Record<string, unknown>) => ({
    id: 5, kind: 'other', title: 'IELTS qabul', subject: 'IELTS', durationMin: 90, status: 'published', format: 'entrance',
    sections: [{ id: 1, skill: 'reading', title: 'R', instructions: '', passage: '', questions: [{ id: 1, kind: 'mcq', prompt: 'q', options: ['a', 'b'], correctIndex: 0, answer: null, points: 1 }] }],
    ...patch,
  });
  const build = (found: unknown, rows: unknown[] = []) => {
    const query = vi.fn(async () => rows.shift());
    const dataSource = { query, transaction: async (run: (manager: { query: typeof query }) => unknown) => run({ query }) };
    return new ExamEventsService(dataSource as never, { get: vi.fn(async () => found), getWithSpeakingAudio: vi.fn(async () => found) } as never, {} as never, {} as never);
  };

  it('refuses a paper that is not an entrance paper', async () => {
    await expect(build(paper({ format: 'cefr-ielts' })).startEntrance(dto, 1, scope)).rejects.toThrow('qabul varağı emas');
  });

  it('refuses an unpublished paper', async () => {
    await expect(build(paper({ status: 'draft' })).startEntrance(dto, 1, scope)).rejects.toThrow('naşr qilinmagan');
  });

  it('refuses a student who did not apply for the paper subject', async () => {
    const svc = build(paper({}), [[{ id: dto.studentId, subjects: ['Matematika'] }]]);
    await expect(svc.startEntrance(dto, 1, scope)).rejects.toThrow('IELTS fanidan qabulga yozilmagan');
  });

  it('refuses to put an entrance paper on a group', async () => {
    const svc = build(paper({}));
    await expect(svc.createEvent({ paperId: 5, groupId: 1, examDate: '2026-12-16' }, 1, scope)).rejects.toThrow('guruhga emas');
  });
});
