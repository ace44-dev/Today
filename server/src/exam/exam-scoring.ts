export type ExamQuestion = {
  id: number;
  prompt: string;
  choices: string[];
  answerIndex: number;
};

export type ExamScore = {
  score: number;
  total: number;
  reachedLevel: number;
};

export const EXAM_LEVEL_COUNT = 4;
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
