/** Xodim testlari: savol tanlash, aralashtirish, baholash, daraja. Sof mantiq, bazasiz. */

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Level = (typeof LEVELS)[number];
export type QuestionKind = 'mcq' | 'short' | 'open';
/** Xodim javobi: variantli savolda variant indeksi, qisqa va yozma savolda matn. */
export type Answer = number | string | null;
/** `answer`: qisqa savolda qabul qilinadigan javoblar (`;` yoki yangi qator bilan), yozma savolda baholovchiga ko'rsatma. */
export type BankQuestion = { id: number; level: string | null; text: string; options: string[]; correct: number; imageUrl?: string | null; explanation?: string | null; kind?: QuestionKind; answer?: string | null };
export type TestItem = { qid: number; level: string | null; text: string; options: string[]; correct: number; imageUrl?: string | null; explanation?: string | null; kind?: QuestionKind; answer?: string | null };
export type Rng = () => number;

export function shuffle<T>(input: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...input];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * n ta savol tanlaydi. Daraja belgilangan savollar bo'lsa, darajalar bo'yicha teng taqsimlanadi.
 * Har guruhda avval xodim yaqinda ko'rmagan savollar olinadi, yetmasa qolganlari.
 */
export function pickQuestions(bank: readonly BankQuestion[], n: number, seen: ReadonlySet<number>, rng: Rng = Math.random): BankQuestion[] {
  const target = Math.min(n, bank.length);
  const groups = new Map<string, BankQuestion[]>();
  for (const q of bank) {
    const key = q.level ?? '-';
    groups.set(key, [...(groups.get(key) ?? []), q]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, list]) => {
    const fresh = shuffle(list.filter((q) => !seen.has(q.id)), rng);
    const old = shuffle(list.filter((q) => seen.has(q.id)), rng);
    return [...fresh, ...old];
  });
  const picked: BankQuestion[] = [];
  let round = 0;
  while (picked.length < target) {
    let added = false;
    for (const list of ordered) {
      if (picked.length >= target) break;
      if (round < list.length) { picked.push(list[round]); added = true; }
    }
    if (!added) break;
    round += 1;
  }
  return shuffle(picked, rng);
}

export const kindOf = (item: { kind?: QuestionKind }): QuestionKind => item.kind ?? 'mcq';

const normText = (value: string) => value.toLowerCase().replace(/[‘’`ʻ'"]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Qisqa savolning qabul qilinadigan javoblari. */
export const acceptedAnswers = (answer: string | null | undefined): string[] =>
  (answer ?? '').split(/[;\n|]/).map((a) => a.trim()).filter(Boolean);

/** Variantli va qisqa savol avtomatik tekshiriladi; yozma savol hech qachon. */
export function isAutoCorrect(item: TestItem, answer: Answer | undefined): boolean {
  const kind = kindOf(item);
  if (kind === 'mcq') return answer === item.correct;
  if (kind === 'short') return typeof answer === 'string' && acceptedAnswers(item.answer).some((a) => normText(a) === normText(answer) && normText(a) !== '');
  return false;
}

/** Mijoz javoblarini tozalaydi: variantli savolda to'g'ri indeks, boshqalarda 2000 belgigacha matn. */
export function cleanAnswers(items: readonly TestItem[], raw: readonly Answer[]): Answer[] {
  return items.map((item, i) => {
    const a = raw[i];
    if (kindOf(item) === 'mcq') return Number.isInteger(a) && (a as number) >= 0 && (a as number) < item.options.length ? (a as number) : null;
    const text = typeof a === 'string' ? a.trim().slice(0, 2000) : '';
    return text || null;
  });
}

/** Variantlar tartibi aralashadi, to'g'ri javob indeksi yangi o'rniga ko'chadi. Qisqa va yozma savolda variant yo'q. */
export function buildItems(questions: readonly BankQuestion[], rng: Rng = Math.random): TestItem[] {
  return questions.map((q) => {
    if (q.kind === 'short' || q.kind === 'open') {
      return { qid: q.id, level: q.level, text: q.text, options: [], correct: 0, imageUrl: q.imageUrl ?? null, explanation: q.explanation ?? null, kind: q.kind, answer: q.answer ?? null };
    }
    const order = shuffle(q.options.map((_, index) => index), rng);
    return { qid: q.id, level: q.level, text: q.text, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct), imageUrl: q.imageUrl ?? null, explanation: q.explanation ?? null };
  });
}

export const GRADE_SCORES = [0, 0.5, 1] as const;

/**
 * Natija: variantli va qisqa savollar avtomatik, yozma savollar baholovchi bergan ball (0, 0.5, 1) bilan.
 * Yozma savol hali baholanmagan bo'lsa `pending` true: foiz hozircha faqat avtomatik qismni hisobga oladi.
 */
export function gradeTest(items: readonly TestItem[], answers: readonly Answer[], grades: readonly (number | null)[] = []) {
  let correct = 0; let open = 0; let points = 0; let pending = false;
  items.forEach((item, index) => {
    if (kindOf(item) === 'open') {
      open += 1;
      const g = grades[index];
      if (typeof g === 'number') points += g; else pending = true;
    } else if (isAutoCorrect(item, answers[index])) { correct += 1; points += 1; }
  });
  return { correct, total: items.length, open, pending, percent: items.length ? Math.round((points / items.length) * 100) : 0 };
}

/**
 * Til darajasi: darajalar pastdan yuqoriga tekshiriladi, har darajadagi to'g'ri javoblar foizi `passPercent` dan past
 * bo'lgan birinchi darajada to'xtaydi. Daraja belgilangan savol bo'lmasa `null`; birinchi darajadan o'tilmasa `'A0'` (A1 dan past).
 */
export function computeLevel(items: readonly TestItem[], answers: readonly Answer[], passPercent: number): string | null {
  const stats = new Map<string, { right: number; all: number }>();
  items.forEach((item, index) => {
    if (!item.level || kindOf(item) === 'open') return;
    const s = stats.get(item.level) ?? { right: 0, all: 0 };
    s.all += 1;
    if (isAutoCorrect(item, answers[index])) s.right += 1;
    stats.set(item.level, s);
  });
  if (stats.size === 0) return null;
  let level = 'A0';
  for (const name of LEVELS) {
    const s = stats.get(name);
    if (!s) continue;
    if ((s.right / s.all) * 100 < passPercent) break;
    level = name;
  }
  return level;
}

const DAY = 86_400_000;
const toDay = (value: string) => Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));

/** Davriy test vaqti keldimi: oxirgi test (yoki ishga kirgan sana) + interval <= bugun. */
export function isPeriodicDue(input: { intervalDays: number | null; lastDoneDate: string | null; hireDate: string | null; today: string }): boolean {
  if (!input.intervalDays) return false;
  const base = input.lastDoneDate ?? input.hireDate;
  if (!base) return true;
  return toDay(input.today) - toDay(base) >= input.intervalDays * DAY;
}
