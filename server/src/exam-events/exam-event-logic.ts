import { formatIndexList, parseIndexList, splitAlternatives } from '../exam-papers/answer-rules.js';

/** Guruh imtihoni: toza mantiq (DB'siz) — varaq tekshiruvi, qotirish, aralashtirish va ball hisobi. */

export type SourceQuestion = { id: number; kind: string; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; imageUrl?: string | null; /** Speaking savolining AI ovozi (`/uploads/...mp3`). */ audioUrl?: string | null };
export type SourceSection = { id: number; skill: string; title: string; instructions: string; passage: string; audioUrl?: string | null; questions: SourceQuestion[] };
export type SourcePaper = { id: number; kind: string; title: string; subject: string; durationMin: number | null; sections: SourceSection[] };

export type SnapshotQuestion = { id: number; kind: 'mcq' | 'short' | 'multi' | 'open'; prompt: string; options: string[] | null; correctIndex: number | null; answer: string | null; points: number; imageUrl: string | null; audioUrl?: string | null };
export type SnapshotSection = { id: number; skill: string; title: string; instructions: string; passage: string; audioUrl?: string | null; questions: SnapshotQuestion[] };
export type PaperSnapshot = { paperId: number; title: string; kind: string; subject: string; durationMin: number | null; sections: SnapshotSection[] };

export type SittingAnswers = Record<string, number | string>;
export type SittingScore = { score: number; maxScore: number; sections: { sectionId: number; score: number; max: number }[]; pending: number };
/** Ochiq javoblar uchun imtihonchi qo'ygan ballar: savol id → ball. */
export type ManualScores = Record<string, number>;
/** Ochiq (yozma) javobning eng uzun matni. */
export const MAX_OPEN_ANSWER = 8000;

const NO_AUDIO_MESSAGE = 'Listening bölimida audio yuklanmagan.';

/** Varaqni tayinlab bo'ladimi: bo'lmasa sababi, bo'lsa null. */
export function unsupportedReason(paper: SourcePaper): string | null {
  const questions = paper.sections.flatMap((section) => section.questions);
  if (paper.sections.some((section) => section.skill === 'listening' && !section.audioUrl)) return NO_AUDIO_MESSAGE;
  if (questions.length === 0) return 'Varaqda savol yöq.';
  return null;
}

/** Tayinlash paytida varaqni qotiradi: bo'sh bo'limlar tashlanadi. */
/**
 * CEFR imtihoni tartibi qat'iy: Listening → Reading → Writing → Speaking (O'zbekiston milliy CEFR: Listening 45 daq, Reading 60,
 * Writing 60, Speaking 15). Har bo'lim ichida muallif tartibi saqlanadi. Fan turi "general" bo'limlar boshida qoladi.
 */
export const SKILL_ORDER = ['listening', 'reading', 'writing', 'speaking'] as const;
const SKILL_WEIGHT: Record<string, number> = { listening: 45, reading: 60, writing: 60, speaking: 15 };
const skillRank = (skill: string | undefined) => { const index = (SKILL_ORDER as readonly string[]).indexOf(skill ?? ""); return index === -1 ? -1 : index; };
export function orderSections<T extends { skill?: string }>(sections: T[]): T[] {
  return sections.map((section, index) => ({ section, index })).sort((a, b) => skillRank(a.section.skill) - skillRank(b.section.skill) || a.index - b.index).map((item) => item.section);
}

/** Imtihon bosqichlari: ketma-ket bir xil ko'nikmali bo'limlar bitta bosqich. Kamida ikki til ko'nikmasi bo'lsagina bosqichlar ishlaydi. */
export function examStages(sections: { skill: string }[], totalMin: number | null): { skill: string; limitSec: number | null }[] {
  const skills = sections.map((section) => section.skill).filter((skill, index, all) => skill !== 'general' && all.indexOf(skill) === index);
  if (skills.length < 2) return [];
  const sum = skills.reduce((acc, skill) => acc + (SKILL_WEIGHT[skill] ?? 30), 0);
  return skills.map((skill) => ({ skill, limitSec: totalMin ? Math.max(60, Math.round((totalMin * 60 * (SKILL_WEIGHT[skill] ?? 30)) / sum)) : null }));
}

export function buildSnapshot(paper: SourcePaper): PaperSnapshot {
  const sections = orderSections(paper.sections)
    .map((section) => ({
      id: section.id, skill: section.skill, title: section.title, instructions: section.instructions, passage: section.passage,
      audioUrl: section.skill === 'listening' ? section.audioUrl ?? null : null,
      questions: section.questions
        .filter((q): q is SourceQuestion & { kind: 'mcq' | 'short' | 'multi' | 'open' } => q.kind === 'mcq' || q.kind === 'short' || q.kind === 'multi' || q.kind === 'open')
        .map((q) => ({ id: q.id, kind: q.kind, prompt: q.prompt, options: q.options, correctIndex: q.correctIndex, answer: q.answer, points: q.points, imageUrl: q.imageUrl ?? null, ...(section.skill === 'speaking' ? { audioUrl: q.audioUrl ?? null } : {}) })),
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
  if (q.kind === 'open') return false; // oçiq javobni imtihonçi baholaydi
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

/** Og'zaki (Speaking) bo'lim: planshetda chiqmaydi, imtihonchi o'quvchi bilan gaplashib ball qo'yadi. */
export const isOralSection = (section: { skill: string }) => section.skill === 'speaking';

/** Qotirilgan varaqdagi ochiq (yozma va og'zaki) savollar, bo'lim nomi bilan; `oral` — imtihonchi og'zaki baholaydi. */
export function openQuestions(snapshot: PaperSnapshot) {
  return snapshot.sections.flatMap((section) => section.questions.filter((q) => q.kind === 'open').map((q) => ({ sectionId: section.id, sectionTitle: section.title, oral: isOralSection(section), question: q })));
}

/** So'zlar soni (bo'shliq bo'yicha ajratiladi). */
export const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/**
 * Imtihonchi kiritgan ballarni tekshiradi: faqat ochiq savollar, 0 dan savol balligacha butun son.
 * Yaroqli bo'lsa `{ scores }`, aks holda `{ error }`.
 */
export function parseManualScores(snapshot: PaperSnapshot, raw: unknown): { scores: ManualScores } | { error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Ballar körsatilmagan.' };
  const open = new Map(openQuestions(snapshot).map((item) => [String(item.question.id), item.question]));
  const scores: ManualScores = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const q = open.get(key);
    if (!q) return { error: 'Bu savol oçiq savol emas yoki varaqda yöq.' };
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > q.points) return { error: `Ball 0 dan ${q.points} gaça butun son bölişi kerak.` };
    scores[key] = value;
  }
  return { scores };
}

/**
 * Javoblarni qotirilgan varaq bo'yicha baholaydi. Ochiq savol imtihonchi balli bilan hisoblanadi;
 * balli yo'q ochiq savollar soni `pending` da (0 bo'lsa natija to'liq).
 */
export function scoreSitting(snapshot: PaperSnapshot, answers: SittingAnswers, manual: ManualScores = {}): SittingScore {
  let pending = 0;
  const sections = snapshot.sections.map((section) => {
    let score = 0;
    let max = 0;
    for (const q of section.questions) {
      max += q.points;
      if (q.kind === 'open') {
        const given = manual[String(q.id)];
        if (typeof given === 'number') score += Math.min(q.points, Math.max(0, given));
        else pending += 1;
        continue;
      }
      if (isCorrect(q, answers[String(q.id)])) score += q.points;
    }
    return { sectionId: section.id, score, max };
  });
  return { score: sections.reduce((sum, s) => sum + s.score, 0), maxScore: sections.reduce((sum, s) => sum + s.max, 0), sections, pending };
}

export type EntranceBreakdown = {
  score: number;
  /** Hisobga olingan ball chegarasi: imtihonchi hali baholamagan yozma savollar kirmaydi. */
  max: number;
  percent: number;
  /** Baholanmagan yozma savollar soni (0 bo'lsa natija to'liq). */
  pending: number;
  skills: { skill: string; score: number; max: number; pending: number }[];
};

/**
 * IELTS/CEFR qabul imtihoni natijasi: har bo'lim (skill) bo'yicha va umumiy foiz.
 * Yozma topshiriq baholanmaguncha foiz faqat qolgan bo'limlar bo'yicha hisoblanadi.
 */
export function entranceBreakdown(snapshot: PaperSnapshot, answers: SittingAnswers, manual: ManualScores = {}): EntranceBreakdown {
  const bySkill = new Map<string, { score: number; max: number; pending: number }>();
  for (const section of snapshot.sections) {
    const entry = bySkill.get(section.skill) ?? { score: 0, max: 0, pending: 0 };
    for (const q of section.questions) {
      if (q.kind === 'open') {
        const given = manual[String(q.id)];
        if (typeof given === 'number') { entry.max += q.points; entry.score += Math.min(q.points, Math.max(0, given)); }
        else entry.pending += 1;
        continue;
      }
      entry.max += q.points;
      if (isCorrect(q, answers[String(q.id)])) entry.score += q.points;
    }
    bySkill.set(section.skill, entry);
  }
  const skills = [...bySkill.entries()].map(([skill, value]) => ({ skill, ...value }));
  const score = skills.reduce((sum, item) => sum + item.score, 0);
  const max = skills.reduce((sum, item) => sum + item.max, 0);
  return { score, max, percent: max > 0 ? Math.round((score / max) * 100) : 0, pending: skills.reduce((sum, item) => sum + item.pending, 0), skills };
}

/** Foizdan guruh darajasi: <35% → 1 (A1–A2), <60% → 2 (B1), <80% → 3 (B2), undan yuqori → 4 (C1+). `cefrToGroupLevel` bilan bir xil darajalar. */
export function entranceLevel(percent: number): number {
  if (percent < 35) return 1;
  if (percent < 60) return 2;
  if (percent < 80) return 3;
  return 4;
}

/** Qolgan kutish vaqti o'qiladigan ko'rinishda: "4 daqiqa 20 soniya", "35 soniya". Kamida 1 soniya. */
export function waitText(ms: number): string {
  const total = Math.max(1, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return [minutes ? `${minutes} daqiqa` : '', seconds ? `${seconds} soniya` : ''].filter(Boolean).join(' ');
}

export type PaperCandidate = { id: number; uses: number; lastUsed: string | null };

/**
 * Guruhga tasodifiy varaq tanlash. Imtihonchi varaq tanlamaydi: shu fan bo'yicha nashr qilinganlardan biri tushadi.
 * Guruh hali topshirmagan varaqlar ustun; hammasi topshirilgan bo'lsa eng kam ishlatilganlardan, oxirgi tushganini chetlab.
 * `random` 0 dan 1 gacha qaytaradi (testda aniq qiymat berish uchun).
 */
export function pickPaperId(candidates: PaperCandidate[], random: () => number = Math.random): number | null {
  if (candidates.length === 0) return null;
  const fewest = Math.min(...candidates.map((item) => item.uses));
  let pool = candidates.filter((item) => item.uses === fewest);
  if (pool.length > 1 && fewest > 0) {
    const last = pool.reduce((a, b) => ((a.lastUsed ?? '') >= (b.lastUsed ?? '') ? a : b));
    pool = pool.filter((item) => item.id !== last.id);
  }
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))].id;
}
