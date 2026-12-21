/** Xodim testlari: savol tanlash, aralashtirish, baholash, daraja. Sof mantiq, bazasiz. */

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type Level = (typeof LEVELS)[number];
export type BankQuestion = { id: number; level: string | null; text: string; options: string[]; correct: number; imageUrl?: string | null; explanation?: string | null };
export type TestItem = { qid: number; level: string | null; text: string; options: string[]; correct: number; imageUrl?: string | null; explanation?: string | null };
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

/** Variantlar tartibi aralashadi, to'g'ri javob indeksi yangi o'rniga ko'chadi. */
export function buildItems(questions: readonly BankQuestion[], rng: Rng = Math.random): TestItem[] {
  return questions.map((q) => {
    const order = shuffle(q.options.map((_, index) => index), rng);
    return { qid: q.id, level: q.level, text: q.text, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct), imageUrl: q.imageUrl ?? null, explanation: q.explanation ?? null };
  });
}

export function gradeTest(items: readonly TestItem[], answers: readonly (number | null)[]) {
  const correct = items.reduce((sum, item, index) => sum + (answers[index] === item.correct ? 1 : 0), 0);
  return { correct, total: items.length, percent: items.length ? Math.round((correct / items.length) * 100) : 0 };
}

/**
 * Til darajasi: darajalar pastdan yuqoriga tekshiriladi, har darajadagi to'g'ri javoblar foizi `passPercent` dan past
 * bo'lgan birinchi darajada to'xtaydi. Daraja belgilangan savol bo'lmasa `null`; birinchi darajadan o'tilmasa `'A0'` (A1 dan past).
 */
export function computeLevel(items: readonly TestItem[], answers: readonly (number | null)[], passPercent: number): string | null {
  const stats = new Map<string, { right: number; all: number }>();
  items.forEach((item, index) => {
    if (!item.level) return;
    const s = stats.get(item.level) ?? { right: 0, all: 0 };
    s.all += 1;
    if (answers[index] === item.correct) s.right += 1;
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
