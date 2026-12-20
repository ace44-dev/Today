export type ExamQuestion = {
  id: number;
  prompt: string;
  choices: string[];
  answerIndex: number;
  /** Savol mavzusi (ixtiyoriy; eski testlarda yo'q). */
  topic?: string;
  /** Bosqich (1–3). Eski testlarda yo'q: u holda har bosqich 15 savol deb olinadi. */
  level?: number;
};

export type ExamScore = {
  score: number;
  total: number;
  reachedLevel: number;
};

/** Oddiy test 3 bosqichdan iborat, har bosqichda ko'pi bilan 15 savol (bankda kam bo'lsa shuncha). */
export const EXAM_LEVEL_COUNT = 3;
/** Bosqichdan o'tish: savollarning kamida 80% to'g'ri (15 dan 3 xato, 10 dan 2 xato). */
export const PASS_RATIO = 0.8;
/** Test tuzish uchun bankda har bosqichda kamida shuncha faol savol bo'lishi kerak. */
export const EXAM_MIN_QUESTIONS_PER_LEVEL = 5;
/** Erishilgan daraja shkalasi 1–4 (guruh darajalari bilan bir xil): 1 — 1-bosqichdan o'tmadi, 4 — hamma bosqichdan o'tdi. */
export const MAX_REACHED_LEVEL = EXAM_LEVEL_COUNT + 1;

export const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

/**
 * CEFR daraja → guruh darajasi (1–4, daraja testi bilan bir xil shkala):
 * A1–A2 → 1, B1 → 2, B2 → 3, C1–C2 → 4. Tasdiqlanmasa (ikkala skill 60% dan past) bir daraja past, kamida 1.
 */
export function cefrToGroupLevel(claimed: string, confirmed: boolean): number {
  const index = Math.max(0, CEFR_ORDER.indexOf(claimed as (typeof CEFR_ORDER)[number]));
  const claimedLevel = [1, 1, 2, 3, 4, 4][index];
  return confirmed ? claimedLevel : Math.max(1, claimedLevel - 1);
}
/** Bir bosqichdagi eng ko'p savol soni. */
export const EXAM_QUESTIONS_PER_LEVEL = 15;
/** Muallif bosqichga belgilay oladigan savollar sonining yuqori chegarasi (xavfsizlik uchun). */
export const EXAM_MAX_QUESTIONS_PER_LEVEL = 200;

/** Bosqichdan o'tish uchun ruxsat etilgan xatolar soni (bosqichdagi savollar soniga qarab). */
export function maxWrongToPass(size: number): number {
  return Math.floor(size * (1 - PASS_RATIO) + 1e-9);
}

/** Imtihonchi belgilagan `minCorrect` (15 savollik bosqich uchun) boshqa o'lchamga proporsional keltiriladi. */
export function requiredCorrect(minCorrect: number, size: number): number {
  return Math.min(size, Math.ceil((minCorrect * size) / EXAM_QUESTIONS_PER_LEVEL));
}

/** Har bosqichdagi savollar soni (savollar bosqich bo'yicha ketma-ket turadi). */
export function levelSizes(questions: ExamQuestion[]): number[] {
  const sizes = Array.from({ length: EXAM_LEVEL_COUNT }, () => 0);
  if (questions.length > 0 && questions.every((q) => Number.isInteger(q.level) && q.level! >= 1 && q.level! <= EXAM_LEVEL_COUNT)) {
    for (const q of questions) sizes[q.level! - 1] += 1;
    return sizes;
  }
  return sizes.map((_, level) => Math.max(0, Math.min(EXAM_QUESTIONS_PER_LEVEL, questions.length - level * EXAM_QUESTIONS_PER_LEVEL)));
}

/** Savol tartib raqami qaysi bosqichga tegishli (0-dan). */
export function levelOfIndex(sizes: number[], index: number): number {
  let end = 0;
  for (let level = 0; level < sizes.length; level += 1) {
    end += sizes[level];
    if (index < end) return level;
  }
  return sizes.length - 1;
}

/**
 * Javoblarni tekshiradi. Test 4 darajadan (10 tadan savol) iborat:
 * darajada 3 tadan kam xato bo'lsa, o'quvchi shu darajani topshirgan
 * hisoblanadi va keyingi darajaga o'tadi.
 */
export function scoreExamAnswers(questions: ExamQuestion[], answers: number[]): ExamScore {
  let score = 0;
  const sizes = levelSizes(questions);
  const wrongByLevel = Array.from({ length: EXAM_LEVEL_COUNT }, () => 0);
  questions.forEach((question, index) => {
    if (answers[index] === question.answerIndex) {
      score += 1;
    } else {
      wrongByLevel[levelOfIndex(sizes, index)] += 1;
    }
  });
  let reachedLevel = 1;
  for (let level = 0; level < EXAM_LEVEL_COUNT; level += 1) {
    if (sizes[level] > 0 && wrongByLevel[level] <= maxWrongToPass(sizes[level])) reachedLevel = level + 2;
    else break;
  }
  return { score, total: questions.length, reachedLevel: Math.min(reachedLevel, MAX_REACHED_LEVEL) };
}

/**
 * Daraja shartiga ko'ra test to'xtatilishi kerakmi? To'liq javob berilgan
 * birinchi darajada to'g'ri javoblar `minCorrect` dan kam bo'lsa, shu daraja
 * raqamini (1–3) qaytaradi; aks holda null. `answers` da -1 yoki yo'q javob
 * — javob berilmagan.
 */
export function findStopLevel(questions: ExamQuestion[], answers: number[], minCorrect: number): number | null {
  const sizes = levelSizes(questions);
  let from = 0;
  for (let level = 0; level < EXAM_LEVEL_COUNT; level += 1) {
    const size = sizes[level];
    if (size === 0) return null;
    const slice = questions.slice(from, from + size);
    const answered = slice.every((_, index) => (answers[from + index] ?? -1) >= 0);
    if (!answered) return null;
    const correct = slice.filter((question, index) => answers[from + index] === question.answerIndex).length;
    if (correct < requiredCorrect(minCorrect, size)) return level + 1;
    from += size;
  }
  return null;
}

export type ExamAnalysis = {
  /** Har darajada nechta savolga to'g'ri javob berilgan. */
  levels: Array<{ level: number; correct: number; total: number }>;
  /** Mavzusi ko'rsatilgan savollar bo'yicha natija (eng zaifi birinchi). */
  topics: Array<{ topic: string; correct: number; total: number }>;
  /** Xato javob berilgan savollar matni (ko'pi bilan 8 ta). */
  wrong: string[];
};

/** Natijaning tafsiloti: daraja va mavzu kesimida, xato savollar. O'qituvchiga bildirishnoma uchun saqlanadi. */
export function analyzeExamAnswers(questions: ExamQuestion[], answers: number[]): ExamAnalysis {
  const levels = Array.from({ length: EXAM_LEVEL_COUNT }, (_, index) => ({ level: index + 1, correct: 0, total: 0 }));
  const topics = new Map<string, { topic: string; correct: number; total: number }>();
  const wrong: string[] = [];
  const sizes = levelSizes(questions);
  questions.forEach((question, index) => {
    const ok = answers[index] === question.answerIndex;
    const level = levels[levelOfIndex(sizes, index)];
    level.total += 1;
    if (ok) level.correct += 1;
    else if (wrong.length < 8) wrong.push(question.prompt);
    const name = question.topic?.trim();
    if (name) {
      const entry = topics.get(name) ?? { topic: name, correct: 0, total: 0 };
      entry.total += 1;
      if (ok) entry.correct += 1;
      topics.set(name, entry);
    }
  });
  return {
    levels,
    topics: [...topics.values()].sort((a, b) => a.correct / a.total - b.correct / b.total || a.topic.localeCompare(b.topic)),
    wrong,
  };
}
