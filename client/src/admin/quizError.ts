import type { QuizQuestion } from "../services/hrApi";

/** Saqlashdan oldin: bo'sh savol yoki variant qolmasin. Xato matnini qaytaradi. */
export function quizError(questions: QuizQuestion[]): string {
  for (const [i, q] of questions.entries()) {
    if (!q.text.trim()) return `${i + 1}-savol matnini yozing.`;
    if (q.options.some((o) => !o.trim())) return `${i + 1}-savolda bo‘sh variant bor.`;
  }
  return "";
}
