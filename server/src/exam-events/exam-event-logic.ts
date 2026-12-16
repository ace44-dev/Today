import { formatIndexList, parseIndexList, splitAlternatives } from '../exam-papers/answer-rules.js';

/** Guruh imtihoni: toza mantiq (DB'siz) — varaq tekshiruvi, qotirish, aralashtirish va ball hisobi. */

export type SourceQuestion = { id: number; kind: string; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; imageUrl?: string | null };
export type SourceSection = { id: number; skill: string; title: string; instructions: string; passage: string; audioUrl?: string | null; questions: SourceQuestion[] };
export type SourcePaper = { id: number; kind: string; title: string; subject: string; durationMin: number | null; sections: SourceSection[] };

export type SnapshotQuestion = { id: number; kind: 'mcq' | 'short' | 'multi'; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; imageUrl: string | null };
export type SnapshotSection = { id: number; skill: string; title: string; instructions: string; passage: string; audioUrl?: string | null; questions: SnapshotQuestion[] };
export type PaperSnapshot = { paperId: number; title: string; kind: string; subject: string; durationMin: number | null; sections: SnapshotSection[] };

export type SittingAnswers = Record<string, number | string>;
export type SittingScore = { score: number; maxScore: number; sections: { sectionId: number; score: number; max: number }[] };

const UNSUPPORTED_SKILLS = ['writing', 'speaking'];
const UNSUPPORTED_MESSAGE = 'Bu varaqda hali qöllab-quvvatlanmaydigan bölim yoki oçiq savol bor (writing, speaking, oçiq savol). Hozirça variantli, bir neçta variantli, qisqa javobli savollar va listening qöllab-quvvatlanadi.';
const NO_AUDIO_MESSAGE = 'Listening bölimida audio yuklanmagan.';

/** Varaqni tayinlab bo'ladimi: bo'lmasa sababi, bo'lsa null. */
export function unsupportedReason(paper: SourcePaper): string | null {
  const questions = paper.sections.flatMap((section) => section.questions);
  if (paper.sections.some((section) => UNSUPPORTED_SKILLS.includes(section.skill)) || questions.some((q) => q.kind === 'open')) return UNSUPPORTED_MESSAGE;
  if (paper.sections.some((section) => section.skill === 'listening' && !section.audioUrl)) return NO_AUDIO_MESSAGE;
  if (questions.length === 0) return 'Varaqda savol yöq.';
  return null;
}

/** Tayinlash paytida varaqni qotiradi: bo'sh bo'limlar tashlanadi. */
export function buildSnapshot(paper: SourcePaper): PaperSnapshot {
  const sections = paper.sections
    .map((section) => ({
      id: section.id, skill: section.skill, title: section.title, instructions: section.instructions, passage: section.passage,
      audioUrl: section.skill === 'listening' ? section.audioUrl ?? null : null,
      questions: section.questions
        .filter((q): q is SourceQuestion & { kind: 'mcq' | 'short' | 'multi' } => q.kind === 'mcq' || q.kind === 'short' || q.kind === 'multi')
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

/**
 * Qisqa javobni solishtirish uchun: kichik harf, ortiqcha bo'sh joylar birlashtiriladi.
 * Alifbo-befarq: eski (sh, ch, o‘, g‘) va yangi (ş, ç, ö, ğ) imlo bir xil hisoblanadi.
 */
export const normalizeShort = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/ş/g, 'sh')
    .replace(/ç/g, 'ch')
    .replace(/ö/g, 'o')
    .replace(/ğ/g, 'g')
    .replace(/['‘ʻ’`]/g, '');

/** Bitta savol to'g'rimi: variantli (indeks), bir nechta variant (to'plam tengligi), qisqa javob (muqobillardan biri). */
export function isCorrect(q: SnapshotQuestion, given: number | string | undefined): boolean {
  if (q.kind === 'mcq') return typeof given === 'number' && given === q.correctIndex;
  if (q.kind === 'multi') {
    const want = parseIndexList(q.answer);
    const have = typeof given === 'string' ? parseIndexList(given) : null;
    return Boolean(want && want.length > 1 && have && formatIndexList(want) === formatIndexList(have));
  }
  if (typeof given !== 'string' || given.trim() === '') return false;
  const typed = normalizeShort(given);
  return splitAlternatives(q.answer ?? '').some((accepted) => normalizeShort(accepted) === typed);
}

/** Javoblarni qotirilgan varaq bo'yicha baholaydi. Javob kaliti — savol id (matn). */
export function scoreSitting(snapshot: PaperSnapshot, answers: SittingAnswers): SittingScore {
  const sections = snapshot.sections.map((section) => {
    let score = 0;
    let max = 0;
    for (const q of section.questions) {
      max += q.points;
      const given = answers[String(q.id)];
      const correct = isCorrect(q, given);
      if (correct) score += q.points;
    }
    return { sectionId: section.id, score, max };
  });
  return { score: sections.reduce((sum, s) => sum + s.score, 0), maxScore: sections.reduce((sum, s) => sum + s.max, 0), sections };
}
