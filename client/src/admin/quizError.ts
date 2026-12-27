import type { QuizQuestion } from "../services/hrApi";

/**
 * Saqlashdan oldin bo'sh variantlarni olib tashlaydi (yangi savol 4 variant bilan ochiladi, 2–3 tasi yetarli).
 * To'g'ri javob bo'sh variantda bo'lsa correct = -1 qoladi va quizError xato beradi.
 */
export function cleanQuiz(questions: QuizQuestion[]): QuizQuestion[] {
  return questions.map((q) => {
    const kept = q.options.map((text, index) => ({ text, index })).filter((o) => o.text.trim());
    return { ...q, options: kept.map((o) => o.text), correct: kept.findIndex((o) => o.index === q.correct) };
  });
}

/** Saqlashdan oldin: bo'sh savol yoki variant qolmasin. Xato matnini qaytaradi. */
export function quizError(questions: QuizQuestion[]): string {
  for (const [i, q] of questions.entries()) {
    if (!q.text.trim()) return `${i + 1}-savol matnini yozing.`;
    if (q.options.some((o) => !o.trim())) return `${i + 1}-savolda bo‘sh variant bor.`;
    if (q.options.length < 2) return `${i + 1}-savolga kamida 2 ta variant yozing.`;
    if (q.correct < 0 || q.correct >= q.options.length) return `${i + 1}-savolda tö‘g‘ri javobni belgilang.`;
  }
  return "";
}
