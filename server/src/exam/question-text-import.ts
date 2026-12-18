/**
 * Qabul testi savollarini oddiy matndan o'qish (Word yoki Telegramdan nusxalab qo'yiladi):
 *
 *   1-bosqich
 *   1. Kuchning SI birligi?
 *   A) Joul
 *   *B) Nyuton
 *   C) Vatt
 *   D) Paskal
 *
 * To'g'ri variant `*` bilan belgilanadi yoki savoldan keyin "Javob: B" yoziladi.
 * Bosqich sarlavhasi bo'lmasa, tanlangan bosqich ishlatiladi.
 */
/** Savolda variantlar soni: kamida ikkita, ko'pi bilan sakkizta (A–H). */
export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 8;

export type ParsedQuestion = { level: number | null; prompt: string; options: string[]; correctIndex: number };
export type ParsedText = { questions: ParsedQuestion[]; errors: string[] };

const LEVEL_LINE = /^(?:#+\s*)?(?:(\d)\s*[-–.]?\s*(?:bosqi[cçh]+|daraja|level)|(?:bosqi[cçh]+|daraja|level)\s*[:\-]?\s*(\d))\s*(?:\(.*\))?\s*:?$/i;
const OPTION_LINE = /^([*+✓✔]?)\s*([A-Ha-h])\s*[).:]\s*(.+?)\s*([*✓✔]?)$/;
const ANSWER_LINE = /^(?:javob|answer|to['’‘`ʻ]?g['’‘`ʻ]?ri(?:\s+javob)?|töğri(?:\s+javob)?|togri)\s*[:\-]\s*([A-Ha-h1-8])\b/i;
const NUMBER_PREFIX = /^\d{1,3}\s*[).:]\s+/;

type Draft = { level: number | null; prompt: string[]; options: string[]; correct: number[]; answerLetter: number | null };

const emptyDraft = (level: number | null): Draft => ({ level, prompt: [], options: [], correct: [], answerLetter: null });

export function parseQuestionText(text: string): ParsedText {
  const questions: ParsedQuestion[] = [];
  const errors: string[] = [];
  let level: number | null = null;
  let draft = emptyDraft(level);

  const finish = () => {
    const prompt = draft.prompt.join(' ').replace(/\s+/g, ' ').trim();
    const started = prompt || draft.options.length;
    if (!started) { draft = emptyDraft(level); return; }
    const label = prompt ? prompt.slice(0, 50) : '(savol matni yöq)';
    const marked = draft.answerLetter !== null ? [draft.answerLetter] : draft.correct;
    if (!prompt) errors.push(`${label}: savol matni topilmadi.`);
    else if (draft.options.length < MIN_OPTIONS || draft.options.length > MAX_OPTIONS) errors.push(`${label}: ${MIN_OPTIONS} tadan ${MAX_OPTIONS} tagaça variant (A, B, C…) kerak, ${draft.options.length} ta topildi.`);
    else if (marked.length !== 1) errors.push(`${label}: töğri variant bitta bölişi kerak (* belgisi yoki "Javob: B").`);
    else if (marked[0] < 0 || marked[0] >= draft.options.length) errors.push(`${label}: «Javob» harfi variantlar orasida yöq.`);
    else if (new Set(draft.options.map((option) => option.toLowerCase())).size !== draft.options.length) errors.push(`${label}: variantlar bir-biridan farq qilişi kerak.`);
    else questions.push({ level: draft.level, prompt, options: draft.options, correctIndex: marked[0] });
    draft = emptyDraft(level);
  };

  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const levelMatch = LEVEL_LINE.exec(line);
    if (levelMatch) {
      finish();
      level = Number(levelMatch[1] ?? levelMatch[2]);
      draft = emptyDraft(level);
      continue;
    }
    const answerMatch = ANSWER_LINE.exec(line);
    if (answerMatch && draft.options.length) {
      const key = answerMatch[1].toUpperCase();
      draft.answerLetter = /\d/.test(key) ? Number(key) - 1 : key.charCodeAt(0) - 65;
      continue;
    }
    const optionMatch = OPTION_LINE.exec(line);
    if (optionMatch && draft.prompt.length) {
      const [, starBefore, letter, body, starAfter] = optionMatch;
      // Variantlar A, B, C… tartibida ketishi shart; boshqa tartib yangi savol deb olinmaydi.
      if (letter.toUpperCase().charCodeAt(0) - 65 === draft.options.length) {
        draft.options.push(body.trim());
        if (starBefore || starAfter) draft.correct.push(draft.options.length - 1);
        continue;
      }
    }
    // Yangi savol: oldingisi tugagan bo'lsa (variantlar yoki javob bor) yopiladi.
    if (draft.options.length || draft.answerLetter !== null) finish();
    draft.prompt.push(line.replace(NUMBER_PREFIX, ''));
  }
  finish();
  return { questions, errors };
}

/** Matn savollar bloki ko'rinishidami (CSV/JSON emas)? */
export function looksLikeQuestionText(text: string): boolean {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const optionLines = lines.filter((line) => /^[*+✓✔]?\s*[A-Ha-h]\s*[).:]\s*\S/.test(line)).length;
  return optionLines >= 4;
}
