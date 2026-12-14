/** Guruh imtihoni: toza mantiq (DB'siz) — varaq tekshiruvi, qotirish, aralashtirish va ball hisobi. */

export type SourceQuestion = { id: number; kind: string; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; imageUrl?: string | null };
export type SourceSection = { id: number; skill: string; title: string; instructions: string; passage: string; questions: SourceQuestion[] };
export type SourcePaper = { id: number; kind: string; title: string; subject: string; durationMin: number | null; sections: SourceSection[] };

export type SnapshotQuestion = { id: number; kind: 'mcq' | 'short'; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; imageUrl: string | null };
export type SnapshotSection = { id: number; skill: string; title: string; instructions: string; passage: string; questions: SnapshotQuestion[] };
export type PaperSnapshot = { paperId: number; title: string; kind: string; subject: string; durationMin: number | null; sections: SnapshotSection[] };

export type SittingAnswers = Record<string, number | string>;
export type SittingScore = { score: number; maxScore: number; sections: { sectionId: number; score: number; max: number }[] };

const UNSUPPORTED_SKILLS = ['listening', 'writing', 'speaking'];
const UNSUPPORTED_MESSAGE = 'Bu varaqda hali qo‘llab-quvvatlanmaydigan bo‘lim yoki ochiq savol bor (listening, writing, speaking, ochiq savol). Hozircha faqat variantli va qisqa javobli savollar.';

/** Varaqni tayinlab bo'ladimi: bo'lmasa sababi, bo'lsa null. */
export function unsupportedReason(paper: SourcePaper): string | null {
  const questions = paper.sections.flatMap((section) => section.questions);
  if (paper.sections.some((section) => UNSUPPORTED_SKILLS.includes(section.skill)) || questions.some((q) => q.kind === 'open')) return UNSUPPORTED_MESSAGE;
  if (questions.length === 0) return 'Varaqda savol yo‘q.';
  return null;
}

/** Tayinlash paytida varaqni qotiradi: bo'sh bo'limlar tashlanadi. */
export function buildSnapshot(paper: SourcePaper): PaperSnapshot {
  const sections = paper.sections
    .map((section) => ({
      id: section.id, skill: section.skill, title: section.title, instructions: section.instructions, passage: section.passage,
      questions: section.questions
        .filter((q): q is SourceQuestion & { kind: 'mcq' | 'short' } => q.kind === 'mcq' || q.kind === 'short')
        .map((q) => ({ id: q.id, kind: q.kind, prompt: q.prompt, options: q.options, correctIndex: q.correctIndex, answer: q.answer, points: q.points, imageUrl: q.imageUrl ?? null })),
    }))
    .filter((section) => section.questions.length > 0);
  return { paperId: paper.id, title: paper.title, kind: paper.kind, subject: paper.subject, durationMin: paper.durationMin, sections };
}

/** Seed bo'yicha takrorlanadigan aralashtirish (Fisher–Yates + mulberry32). Kirish massivi o'zgarmaydi. */
export function shuffleOrder(ids: number[], seed: number): number[] {
  const out = [...ids];
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Qisqa javobni solishtirish uchun: kichik harf, ortiqcha bo'sh joylar birlashtiriladi. */
export const normalizeShort = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

/** Javoblarni qotirilgan varaq bo'yicha baholaydi. Javob kaliti — savol id (matn). */
export function scoreSitting(snapshot: PaperSnapshot, answers: SittingAnswers): SittingScore {
  const sections = snapshot.sections.map((section) => {
    let score = 0;
    let max = 0;
    for (const q of section.questions) {
      max += q.points;
      const given = answers[String(q.id)];
      const correct = q.kind === 'mcq'
        ? typeof given === 'number' && given === q.correctIndex
        : typeof given === 'string' && Boolean(q.answer) && given.trim() !== '' && normalizeShort(given) === normalizeShort(q.answer ?? '');
      if (correct) score += q.points;
    }
    return { sectionId: section.id, score, max };
  });
  return { score: sections.reduce((sum, s) => sum + s.score, 0), maxScore: sections.reduce((sum, s) => sum + s.max, 0), sections };
}
