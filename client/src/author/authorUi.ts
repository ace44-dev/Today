import type { PaperKind, PaperQuestion, PaperSection, PaperSkill, PaperStatus } from "../services/academicApi";

export const KIND_LABEL: Record<PaperKind, string> = { mock: "Mock imtihon", midterm: "Oraliq (middle)", final: "Yakuniy", other: "Boşqa" };
export const STATUS_LABEL: Record<PaperStatus, string> = { draft: "Qoralama", published: "Naşr qilingan", archived: "Arxiv" };
export const SKILL_LABEL: Record<PaperSkill, string> = { general: "Umumiy", listening: "Listening", reading: "Reading", writing: "Writing", speaking: "Speaking" };
export const SKILL_HINT: Record<PaperSkill, string> = {
  general: "Variantli, qisqa javobli va oçiq savollarni aralaş qöşiş mumkin",
  listening: "Audio fayl yuklanadi, savollar avtomatik tekşiriladi",
  reading: "Matn (passage) va unga savollar, avtomatik tekşiriladi",
  writing: "Yozma topşiriq: mavzu beriladi, öquvçi matn yozadi. Hozirça examiner baholaydi",
  speaking: "Og‘zaki topshiriq: mavzu yoziladi. Planshetda chiqmaydi: imtihonchi o‘quvchi bilan gaplashib ball qo‘yadi",
};

export const newQuestion = (kind: PaperQuestion["kind"] = "mcq"): PaperQuestion => ({
  // To'g'ri javob oldindan belgilanmaydi: muallif tanlamasa savol "to'liq emas" bo'lib qoladi (jimgina "A" bo'lmaydi).
  kind, prompt: "", options: kind === "mcq" || kind === "multi" ? ["", "", "", ""] : null, correctIndex: null, answer: kind === "short" || kind === "multi" ? "" : null, points: kind === "open" ? 9 : 1,
});

/** Ingliz tili imtihonlari (IELTS skill bo'limlari kerak): fan nomidan aniqlanadi. */
export const isEnglishSubject = (subject: string) => /ingliz|english|ielts|toefl|cefr/i.test(subject);

export const newSection = (skill: PaperSkill): PaperSection => ({
  skill, title: SKILL_LABEL[skill] === "Umumiy" ? "Test savollari" : SKILL_LABEL[skill], instructions: "", passage: "", audioUrl: null,
  durationMin: null,
  questions: [newQuestion(skill === "writing" || skill === "speaking" ? "open" : "mcq")],
});

/**
 * Matndan savollarni o'qish. Bo'sh qator bilan ajratilgan bloklar:
 *   Savol matni
 *   A) variant   (yoki A. / 1) / 1.)
 *   B) variant
 *   Javob: B     (yoki Answer: B / To'g'ri: 2)
 */
export function parseQuestions(text: string): { questions: PaperQuestion[]; skipped: number } {
  const blocks = text.replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const questions: PaperQuestion[] = [];
  let skipped = 0;
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const answerLine = lines.find((l) => /^(javob|answer|to['‘’]?g['‘’]?ri|correct)\s*[:=-]/i.test(l));
    const optionLines = lines.filter((l, i) => i > 0 && /^([A-Fa-f]|\d)[).:]\s*\S/.test(l));
    const promptLines = lines.filter((l) => l !== answerLine && !optionLines.includes(l));
    const prompt = promptLines.join(" ").replace(/^\d+[).]\s*/, "").trim();
    const options = optionLines.map((l) => l.replace(/^([A-Fa-f]|\d)[).:]\s*/, "").trim());
    const raw = answerLine?.split(/[:=-]/).slice(1).join(":").trim() ?? "";
    let correct = -1;
    if (/^[A-Fa-f]$/.test(raw)) correct = raw.toUpperCase().charCodeAt(0) - 65;
    else if (/^\d$/.test(raw)) correct = Number(raw) - 1;
    else if (raw) correct = options.findIndex((o) => o.toLowerCase() === raw.toLowerCase());
    if (prompt.length < 2 || options.length < 2 || options.length > 6 || correct < 0 || correct >= options.length) { skipped += 1; continue; }
    questions.push({ kind: "mcq", prompt, options, correctIndex: correct, answer: null, points: 1 });
  }
  return { questions, skipped };
}

/** Import uchun namuna JSON. */
export const SAMPLE_PAPER = {
  kind: "mock", title: "IELTS Mock 1", subject: "Ingliz tili", durationMin: 165, description: "",
  sections: [
    { skill: "listening", title: "Listening", durationMin: 30, instructions: "Audio ikki marta eşittirilmaydi.", audioUrl: null, passage: "", questions: [{ kind: "mcq", prompt: "Where does the speaker live?", options: ["London", "Paris", "Rome", "Berlin"], correctIndex: 0, points: 1 }] },
    { skill: "reading", title: "Reading", durationMin: 60, passage: "Passage matni şu yerda…", questions: [{ kind: "short", prompt: "What is the main idea?", answer: "education", points: 1 }] },
    { skill: "writing", title: "Writing Task 1", durationMin: 20, questions: [{ kind: "open", prompt: "Describe the chart below (150 words).", points: 9 }] },
    { skill: "speaking", title: "Speaking Part 1", durationMin: 5, questions: [{ kind: "open", prompt: "Tell me about your hometown.", points: 9 }] },
  ],
};
