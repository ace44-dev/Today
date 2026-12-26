/** Test savollarini fayldan olish: AI javobini va Excel qatorlarini tekshirilgan savolga aylantiradi (sof mantiq). */

export type ImportedQuestion = {
  text: string; options: string[]; correct: number; level: string | null; explanation: string | null;
  /** AI ishonchsiz yoki javobni o'zi topgan: HR ko'zdan kechirishi kerak. */
  needsReview: boolean;
};

const LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const REVIEW_BELOW = 0.75;
const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
export const fold = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '').slice(0, 80);

/** Variant boshidagi "A)", "b.", "1-" kabi belgilarni olib tashlaydi. */
export const stripOptionLabel = (option: string) => option.replace(/^\s*(?:\(?[A-Fa-f1-6]\)|[A-Fa-f1-6][.):\-])\s+/, '').trim();

/** Takror variantlarni olib tashlaydi; to'g'ri javob ko'rsatkichi yangi o'rniga ko'chadi. */
function dedupe(options: string[], correct: number): { options: string[]; correct: number } | null {
  const seen = new Map<string, number>();
  const kept: string[] = [];
  let newCorrect = -1;
  options.forEach((option, index) => {
    const key = option.toLowerCase();
    if (!seen.has(key)) { seen.set(key, kept.length); kept.push(option); }
    if (index === correct) newCorrect = seen.get(key) as number;
  });
  return kept.length >= 2 && newCorrect >= 0 ? { options: kept, correct: newCorrect } : null;
}

type Raw = { text?: unknown; options?: unknown; correctIndex?: unknown; level?: unknown; explanation?: unknown; confidence?: unknown; answerFromDocument?: unknown; truncated?: unknown };

/** AI javobidagi bitta savolni tekshiradi. Yaroqsiz bo'lsa `null`. */
export function normalizeAiQuestion(raw: Raw): ImportedQuestion | null {
  const text = str(raw.text, 1000);
  if (text.length < 3 || raw.truncated === true || !Array.isArray(raw.options)) return null;
  const options = raw.options.map((o) => stripOptionLabel(str(o, 300))).filter(Boolean).slice(0, 6);
  const index = Number(raw.correctIndex);
  if (options.length < 2 || !Number.isInteger(index) || index < 0 || index >= options.length) return null;
  const unique = dedupe(options, index);
  if (!unique) return null;
  const confidence = typeof raw.confidence === 'number' ? raw.confidence : 0.5;
  const level = typeof raw.level === 'string' && LEVELS.has(raw.level.toUpperCase()) ? raw.level.toUpperCase() : null;
  return {
    text, options: unique.options, correct: unique.correct, level, explanation: str(raw.explanation, 500) || null,
    needsReview: confidence < REVIEW_BELOW || raw.answerFromDocument !== true,
  };
}

/** Bir nechta qismdan kelgan savollarni birlashtiradi: oldingi qism oxiridagi takrorlar (matn bir xil) tashlanadi. */
export function mergeQuestions(lists: ImportedQuestion[][], max = 300): ImportedQuestion[] {
  const seen = new Set<string>();
  const out: ImportedQuestion[] = [];
  for (const list of lists) {
    for (const q of list) {
      const key = fold(q.text);
      if (!key || seen.has(key)) continue;
      seen.add(key); out.push(q);
      if (out.length >= max) return out;
    }
  }
  return out;
}

// ---- Excel ----

const norm = (value: string) => value.toLowerCase().replace(/[‘’`ʻ']/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
const HEADERS = {
  text: ['savol', 'question', 'matn', 'вопрос', 'soru'],
  correct: ['togri', 'togrijavob', 'correct', 'correctanswer', 'javob', 'kalit', 'key', 'answer', 'ответ', 'dogru'],
  level: ['daraja', 'level', 'cefr'],
  explanation: ['izoh', 'explanation', 'tushuntirish', 'sharh'],
};
const optionIndex = (header: string): number | null => {
  const h = norm(header);
  const m = /^(?:variant|option|javob|vari?ant|secenek)?([a-f1-6])$/.exec(h);
  if (!m) return null;
  return /[a-f]/.test(m[1]) ? m[1].charCodeAt(0) - 97 : Number(m[1]) - 1;
};

export type SheetResult = { questions: ImportedQuestion[]; skipped: number };

/** Birinchi qator sarlavha bo'lsa ustunlarni nomidan topadi, bo'lmasa: 1-ustun savol, 2..5 variantlar, 6-ustun to'g'ri javob. */
export function parseSheetRows(rows: string[][]): SheetResult {
  const clean = rows.map((r) => r.map((c) => (c ?? '').toString().trim())).filter((r) => r.some(Boolean));
  if (!clean.length) return { questions: [], skipped: 0 };
  const head = clean[0].map(norm);
  const hasHeader = head.some((h) => HEADERS.text.includes(h));
  let textCol = 0; let correctCol = 5; let levelCol = -1; let explanationCol = -1;
  let optionCols: number[] = [1, 2, 3, 4];
  if (hasHeader) {
    textCol = head.findIndex((h) => HEADERS.text.includes(h));
    correctCol = head.findIndex((h) => HEADERS.correct.includes(h));
    levelCol = head.findIndex((h) => HEADERS.level.includes(h));
    explanationCol = head.findIndex((h) => HEADERS.explanation.includes(h));
    const byLetter = clean[0].map((h, i) => ({ i, k: optionIndex(h) })).filter((x) => x.k !== null && x.i !== correctCol && x.i !== textCol);
    optionCols = byLetter.sort((a, b) => (a.k as number) - (b.k as number)).map((x) => x.i);
  }
  const body = hasHeader ? clean.slice(1) : clean;
  const questions: ImportedQuestion[] = [];
  let skipped = 0;
  for (const row of body) {
    const text = (row[textCol] ?? '').slice(0, 1000);
    // Harf/raqam javob to'liq ustunlar bo'yicha topiladi, keyin bo'sh variantlar tashlanadi (B bo'sh, javob C bo'lsa C qoladi).
    const cells = optionCols.map((c) => stripOptionLabel(row[c] ?? ''));
    const answer = correctCol >= 0 ? (row[correctCol] ?? '').trim() : '';
    let cellIndex = -1;
    if (/^[A-Fa-f]$/.test(answer)) cellIndex = answer.toUpperCase().charCodeAt(0) - 65;
    else if (/^[1-6]$/.test(answer)) cellIndex = Number(answer) - 1;
    const kept = cells.map((text, i) => ({ text, i })).filter((o) => o.text).slice(0, 6);
    const options = kept.map((o) => o.text);
    let correct = -1;
    if (cellIndex >= 0) correct = kept.findIndex((o) => o.i === cellIndex);
    else if (answer) correct = options.findIndex((o) => o.toLowerCase() === answer.toLowerCase());
    const unique = correct >= 0 && correct < options.length ? dedupe(options, correct) : null;
    if (text.length < 3 || !unique) { skipped += 1; continue; }
    const levelRaw = levelCol >= 0 ? (row[levelCol] ?? '').toUpperCase() : '';
    questions.push({
      text, options: unique.options, correct: unique.correct, level: LEVELS.has(levelRaw) ? levelRaw : null,
      explanation: explanationCol >= 0 ? (row[explanationCol] ?? '').slice(0, 500) || null : null, needsReview: false,
    });
  }
  return { questions, skipped };
}
