import type { PaperQuestion, PaperQuestionKind, PaperSkill } from "../../services/academicApi";

/** Har savol turining nomi, qaysi bo'limlarda ruxsat etilgani, to'liqlik tekshiruvi va javob ko'rinishi shu yerda. */

export const KIND_NAME: Record<PaperQuestionKind, string> = { mcq: "Variantli", multi: "Bir nechta to‘g‘ri variant", short: "Qisqa javob / to‘ldirish", open: "Ochiq topshiriq" };

export const kindsFor = (skill: PaperSkill): PaperQuestionKind[] =>
  skill === "writing" || skill === "speaking" ? ["open"] : skill === "general" ? ["mcq", "multi", "short", "open"] : ["mcq", "multi", "short"];

/** "0,2" → [0, 2] (tartiblangan, takrorsiz). */
export const parseMulti = (answer: string | null | undefined): number[] =>
  [...new Set((answer ?? "").split(",").map((part) => part.trim()).filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n >= 0))].sort((a, b) => a - b);

export const formatMulti = (list: number[]) => [...list].sort((a, b) => a - b).join(",");

const letter = (i: number) => String.fromCharCode(65 + i);

export function questionProblem(q: PaperQuestion): string | null {
  if (q.prompt.trim().length < 2) return "Savol matni yo‘q";
  if (q.kind === "mcq" || q.kind === "multi") {
    const options = q.options ?? [];
    if (options.length < 2 || options.some((o) => !o.trim())) return "Variantlar to‘liq emas";
    if (q.kind === "mcq" && (q.correctIndex === null || q.correctIndex === undefined || q.correctIndex >= options.length)) return "To‘g‘ri javob belgilanmagan";
    if (q.kind === "multi") {
      const list = parseMulti(q.answer);
      if (list.length < 2 || list.some((i) => i >= options.length)) return "Kamida 2 ta to‘g‘ri variant belgilanmagan";
    }
  }
  if (q.kind === "short" && !(q.answer ?? "").trim()) return "To‘g‘ri javob yozilmagan";
  return null;
}

/** Savol qatorida ko'rinadigan qisqa "to'g'ri javob". */
export function answerText(q: PaperQuestion): string {
  if (q.kind === "mcq") return q.correctIndex === null || q.correctIndex === undefined ? "—" : letter(q.correctIndex);
  if (q.kind === "multi") { const list = parseMulti(q.answer); return list.length ? list.map(letter).join(", ") : "—"; }
  if (q.kind === "short") return (q.answer ?? "").trim() || "—";
  return "";
}
