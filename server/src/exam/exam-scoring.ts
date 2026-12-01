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

/**
 * Javoblarni tekshiradi. Test 3 darajadan (10 tadan savol) iborat:
 * darajada 3 ta xato bo'lsa, o'quvchi shu darajada to'xtagan hisoblanadi.
 * (Alibekning dastlabki implementatsiyasi; xulq-atvor o'zgarmagan.)
 */
export function scoreExamAnswers(questions: ExamQuestion[], answers: number[]): ExamScore {
  let score = 0;
  const wrongByLevel = [0, 0, 0];
  questions.forEach((question, index) => {
    if (answers[index] === question.answerIndex) {
      score += 1;
    } else {
      wrongByLevel[Math.min(2, Math.floor(index / 10))] += 1;
    }
  });
  const reachedLevel = wrongByLevel[0] <= 2 ? (wrongByLevel[1] <= 2 ? 3 : 2) : 1;
  return { score, total: questions.length, reachedLevel };
}
