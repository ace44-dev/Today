/** Mavzu testlari: savollarni tekshirish, baholash va aybdorni aniqlash (sof funksiyalar). */

export type TopicQuestion = { text: string; options: string[]; correct: number };
export type Fault = 'teacher' | 'student' | null;

export const MAX_QUESTIONS = 50;
const MAX_TEXT = 1000;
const MAX_OPTION = 300;

/** Examiner yuborgan savollarni tozalaydi; xato bo'lsa tushunarli xabar bilan Error. */
export function normalizeQuestions(raw: unknown): TopicQuestion[] {
  if (!Array.isArray(raw)) throw new Error('Savollar röyxati notöğri.');
  if (raw.length > MAX_QUESTIONS) throw new Error(`Savollar ${MAX_QUESTIONS} tadan oşmasin.`);
  return raw.map((item, index) => {
    const q = (item ?? {}) as { text?: unknown; options?: unknown; correct?: unknown };
    const text = typeof q.text === 'string' ? q.text.trim().slice(0, MAX_TEXT) : '';
    const options = Array.isArray(q.options) ? q.options.map((o) => (typeof o === 'string' ? o.trim().slice(0, MAX_OPTION) : '')).filter(Boolean) : [];
    const correct = Number(q.correct);
    if (!text) throw new Error(`${index + 1}-savol matni yöq.`);
    if (options.length < 2 || options.length > 6) throw new Error(`${index + 1}-savolda 2 tadan 6 tagaça javob varianti bölsin.`);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) throw new Error(`${index + 1}-savolda tögri javob belgilanmagan.`);
    return { text, options, correct };
  });
}

/** O'quvchi javoblarini baholaydi: answers[i] — tanlangan variant raqami (yoki null). */
export function gradeAnswers(questions: TopicQuestion[], answers: unknown): { correct: number; total: number; percent: number } {
  const picked = Array.isArray(answers) ? answers : [];
  const total = questions.length;
  const correct = questions.reduce((sum, q, i) => sum + (Number(picked[i]) === q.correct ? 1 : 0), 0);
  return { correct, total, percent: total ? Math.round((correct / total) * 10000) / 100 : 0 };
}

/**
 * Past natija kimning aybi: 1–2-daraja — o'qituvchi (mavzuni yaxshi o'tmagan), 3-daraja — o'quvchi (o'zi ustida ishlamagan).
 * O'tgan bo'lsa aybdor yo'q.
 */
export function faultFor(level: number, passed: boolean): Fault {
  if (passed) return null;
  return level <= 2 ? 'teacher' : 'student';
}

/** Daraja ochiqmi: undan oldingi barcha NASHR QILINGAN darajalar ishlangan bo'lsa (nashr qilinmagani to'siq bo'lmaydi). */
export function levelUnlocked(level: number, attemptedLevels: ReadonlySet<number>, publishedLevels: ReadonlySet<number> = new Set([1, 2, 3])): boolean {
  for (let l = 1; l < level; l++) if (publishedLevels.has(l) && !attemptedLevels.has(l)) return false;
  return true;
}

/**
 * Oxirgi urinish past bo'lib, unga ochilgan qayta o'tish (o'qituvchi yoki support) yakunlangan bo'lsa,
 * o'quvchi testni yana ishlaydi. Yana past chiqsa, yana qayta o'tishga tushadi.
 */
export function canRetry(latest: { passed: boolean; makeupStatus: string | null } | null): boolean {
  return Boolean(latest && !latest.passed && latest.makeupStatus === 'done');
}
