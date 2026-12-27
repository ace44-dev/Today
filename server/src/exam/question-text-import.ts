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
 * To'g'ri variant `*` bilan belgilanadi (oldida yoki oxirida), savoldan keyin "Javob: B" yoziladi
 * yoki oxirida javoblar kaliti beriladi: "Javoblar: 1-B, 2-C". Kalit o'zi turgan bosqich savollariga tegishli.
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
const NUMBER_PREFIX = /^(\d{1,3})\s*[).:]\s+/;
const KEY_PREFIX = /^(?:javoblar(?:\s+kaliti)?|javob\s+kaliti|kalit|answers?(?:\s+key)?|key|to['’‘`ʻ]?g['’‘`ʻ]?ri\s+javoblar)\s*[:\-–]?\s*/i;
const KEY_BODY = /^(?:\d{1,3}\s*[-–.)=:]\s*[A-Ha-h]\s*[,;]?\s*)+$/;
const KEY_PAIR = /(\d{1,3})\s*[-–.)=:]\s*([A-Ha-h])/g;

type Draft = { level: number | null; number: number | null; prompt: string[]; options: string[]; correct: number[]; answerLetter: number | null };

const emptyDraft = (level: number | null): Draft => ({ level, number: null, prompt: [], options: [], correct: [], answerLetter: null });

/** "Javoblar: 1-B, 2-C" yoki prefikssiz kamida ikki juft ("1-B, 2-C") bo'lsa, kalit qatori. */
function readKeyLine(line: string): Array<[number, number]> | null {
  const prefix = KEY_PREFIX.exec(line);
  const body = prefix ? line.slice(prefix[0].length).trim() : line;
  if (!KEY_BODY.test(body)) return null;
  const pairs = [...body.matchAll(KEY_PAIR)].map((m) => [Number(m[1]), m[2].toUpperCase().charCodeAt(0) - 65] as [number, number]);
  return prefix || pairs.length >= 2 ? pairs : null;
}

export function parseQuestionText(text: string): ParsedText {
  const questions: ParsedQuestion[] = [];
  const errors: string[] = [];
  let level: number | null = null;
  let draft = emptyDraft(level);
  const drafts: Draft[] = [];
  const keys = new Map<string, number>();
  const keyOf = (lvl: number | null, n: number) => `${lvl ?? '-'}:${n}`;

  // Savol yig'iladi, tekshiruv oxirida: javoblar kaliti savollardan keyin keladi.
  const finish = () => {
    if (draft.prompt.length || draft.options.length) drafts.push(draft);
    draft = emptyDraft(level);
  };

  const validate = (d: Draft) => {
    // Raqamsiz va variantsiz matn (sarlavha, qoida, izoh) savol emas: jim o'tkazib yuboriladi.
    if (!d.options.length && d.number === null && d.answerLetter === null) return;
    const prompt = d.prompt.join(' ').replace(/\s+/g, ' ').trim();
    const label = prompt ? prompt.slice(0, 50) : '(savol matni yöq)';
    const fromKey = d.number !== null ? keys.get(keyOf(d.level, d.number)) : undefined;
    const marked = d.answerLetter !== null ? [d.answerLetter] : d.correct.length ? d.correct : fromKey !== undefined ? [fromKey] : [];
    if (!prompt) errors.push(`${label}: savol matni topilmadi.`);
    else if (d.options.length < MIN_OPTIONS || d.options.length > MAX_OPTIONS) errors.push(`${label}: ${MIN_OPTIONS} tadan ${MAX_OPTIONS} tagaça variant (A, B, C…) kerak, ${d.options.length} ta topildi.`);
    else if (marked.length !== 1) errors.push(`${label}: töğri variant bitta bölişi kerak (* belgisi, "Javob: B" yoki oxirida javoblar kaliti).`);
    else if (marked[0] < 0 || marked[0] >= d.options.length) errors.push(`${label}: «Javob» harfi variantlar orasida yöq.`);
    else if (new Set(d.options.map((option) => option.toLowerCase())).size !== d.options.length) errors.push(`${label}: variantlar bir-biridan farq qilişi kerak.`);
    else questions.push({ level: d.level, prompt, options: d.options, correctIndex: marked[0] });
  };

  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    const keyPairs = readKeyLine(line);
    if (keyPairs) {
      finish();
      for (const [n, index] of keyPairs) keys.set(keyOf(level, n), index);
      continue;
    }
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
    const numbered = NUMBER_PREFIX.exec(line);
    // Raqamli qator yangi savol boshlaydi: oldidagi variantsiz matn savolga qo'shilmaydi.
    if (numbered && draft.prompt.length) {
      if (draft.number !== null) drafts.push(draft);
      draft = emptyDraft(level);
    }
    if (!draft.prompt.length) {
      draft.number = numbered ? Number(numbered[1]) : null;
    }
    draft.prompt.push(line.replace(NUMBER_PREFIX, ''));
  }
  finish();
  drafts.forEach(validate);
  return { questions, errors };
}

/** Matn savollar bloki ko'rinishidami (CSV/JSON emas)? */
export function looksLikeQuestionText(text: string): boolean {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const optionLines = lines.filter((line) => /^[*+✓✔]?\s*[A-Ha-h]\s*[).:]\s*\S/.test(line)).length;
  return optionLines >= 4;
}
