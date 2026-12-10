export type ExamQuestion = {
  id: number;
  prompt: string;
  choices: string[];
  answerIndex: number;
  /** Savol mavzusi (ixtiyoriy; eski testlarda yo'q). */
  topic?: string;
};

export type ExamScore = {
  score: number;
  total: number;
  reachedLevel: number;
};

export const EXAM_LEVEL_COUNT = 4;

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
export const EXAM_QUESTIONS_PER_LEVEL = 10;

/**
 * Javoblarni tekshiradi. Test 4 darajadan (10 tadan savol) iborat:
 * darajada 3 tadan kam xato bo'lsa, o'quvchi shu darajani topshirgan
 * hisoblanadi va keyingi darajaga o'tadi.
 */
export function scoreExamAnswers(questions: ExamQuestion[], answers: number[]): ExamScore {
  let score = 0;
  const wrongByLevel = [0, 0, 0, 0];
  questions.forEach((question, index) => {
    if (answers[index] === question.answerIndex) {
      score += 1;
    } else {
      wrongByLevel[Math.min(EXAM_LEVEL_COUNT - 1, Math.floor(index / EXAM_QUESTIONS_PER_LEVEL))] += 1;
    }
  });
  let reachedLevel = 1;
  for (let level = 0; level < EXAM_LEVEL_COUNT; level += 1) {
    if (wrongByLevel[level] <= 2) reachedLevel = level + 2;
    else break;
  }
  return { score, total: questions.length, reachedLevel: Math.min(reachedLevel, EXAM_LEVEL_COUNT) };
}

/**
 * Daraja shartiga ko'ra test to'xtatilishi kerakmi? To'liq javob berilgan
 * birinchi darajada to'g'ri javoblar `minCorrect` dan kam bo'lsa, shu daraja
 * raqamini (1–4) qaytaradi; aks holda null. `answers` da -1 yoki yo'q javob
 * — javob berilmagan.
 */
export function findStopLevel(questions: ExamQuestion[], answers: number[], minCorrect: number): number | null {
  for (let level = 0; level < EXAM_LEVEL_COUNT; level += 1) {
    const from = level * EXAM_QUESTIONS_PER_LEVEL;
    const slice = questions.slice(from, from + EXAM_QUESTIONS_PER_LEVEL);
    if (slice.length < EXAM_QUESTIONS_PER_LEVEL) return null;
    const answered = slice.every((_, index) => (answers[from + index] ?? -1) >= 0);
    if (!answered) return null;
    const correct = slice.filter((question, index) => answers[from + index] === question.answerIndex).length;
    if (correct < minCorrect) return level + 1;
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
  questions.forEach((question, index) => {
    const ok = answers[index] === question.answerIndex;
    const level = levels[Math.min(EXAM_LEVEL_COUNT - 1, Math.floor(index / EXAM_QUESTIONS_PER_LEVEL))];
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
