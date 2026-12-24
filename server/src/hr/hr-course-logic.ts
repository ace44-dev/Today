/** Kurs (yo'riqnoma) mantig'i: savollarni tekshirish, baholash, darslar ochilishi, imtihon e'loni. Bazasiz, test qilinadi. */

export const COURSE_KINDS = ['public', 'main'] as const;
export type CourseKind = (typeof COURSE_KINDS)[number];

/** Bitta test savoli: matn, 2–6 variant, to'g'ri javob indeksi. */
export interface QuizQuestion { text: string; options: string[]; correct: number }

/** Biriktirilgan fayl: faqat o'zimizga yuklangan PDF yoki rasm. */
export interface LessonFile { url: string; name: string }

export const QUIZ_MAX = 50;
export const EXAM_MAX = 200;
export const FILES_MAX = 10;

const FILE_URL = /^\/uploads\/[A-Za-z0-9._-]+\.(pdf|png|jpe?g|webp)$/i;

/** Savollar ro'yxatini tozalaydi va tekshiradi; xato bo'lsa sababi bilan Error otadi. */
export function cleanQuestions(raw: unknown, max: number): QuizQuestion[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('Savollar ro‘yxat bölsin.');
  if (raw.length > max) throw new Error(`Savollar ${max} tadan oşmasin.`);
  return raw.map((item, index) => {
    const n = index + 1;
    const q = (item ?? {}) as Record<string, unknown>;
    const text = typeof q.text === 'string' ? q.text.trim() : '';
    if (!text) throw new Error(`${n}-savol matni yozilmagan.`);
    if (text.length > 1000) throw new Error(`${n}-savol juda uzun.`);
    const options = Array.isArray(q.options) ? q.options.map((o) => (typeof o === 'string' ? o.trim() : '')) : [];
    if (options.length < 2 || options.length > 6) throw new Error(`${n}-savolda 2 tadan 6 tagaça variant bölsin.`);
    if (options.some((o) => !o || o.length > 300)) throw new Error(`${n}-savolda bo‘sh yoki juda uzun variant bor.`);
    const correct = Number(q.correct);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) throw new Error(`${n}-savolda tö‘g‘ri javob belgilanmagan.`);
    return { text, options, correct };
  });
}

/** Fayllar ro'yxati: faqat o'zimizga yuklangan PDF/rasm, nomi bilan. */
export function cleanFiles(raw: unknown): LessonFile[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw new Error('Fayllar ro‘yxat bölsin.');
  if (raw.length > FILES_MAX) throw new Error(`Fayllar ${FILES_MAX} tadan oşmasin.`);
  return raw.map((item) => {
    const f = (item ?? {}) as Record<string, unknown>;
    const url = typeof f.url === 'string' ? f.url.trim() : '';
    if (!FILE_URL.test(url)) throw new Error('Faqat yuklangan PDF yoki rasm qöşiladi.');
    const name = (typeof f.name === 'string' ? f.name.trim() : '').slice(0, 120) || (url.toLowerCase().endsWith('.pdf') ? 'Hujjat (PDF)' : 'Rasm');
    return { url, name };
  });
}

/** Javoblarni baholaydi: to'g'ri javoblar soni va foiz (savol bo'lmasa 100). */
export function gradeAnswers(questions: QuizQuestion[], answers: unknown): { correct: number; total: number; percent: number; right: boolean[] } {
  const list = Array.isArray(answers) ? answers : [];
  const right = questions.map((q, i) => Number(list[i]) === q.correct);
  const correct = right.filter(Boolean).length;
  const total = questions.length;
  return { correct, total, percent: total === 0 ? 100 : Math.round((correct * 100) / total), right };
}

/** Xodimga savol: to'g'ri javobsiz. */
export function publicQuestions(questions: QuizQuestion[]) {
  return questions.map(({ text, options }) => ({ text, options }));
}

/** Imtihon uchun savollar: aralashtirib, kerakli sonini oladi (son berilmasa hammasi). */
export function pickExamItems(questions: QuizQuestion[], count: number | null, random: () => number = Math.random): QuizQuestion[] {
  const copy = [...questions];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return count && count < copy.length ? copy.slice(0, count) : copy;
}

/** Dars tugadimi: video bo'lsa ko'rilgan, test bo'lsa ishlangan (foizdan qat'i nazar). */
export function lessonDone(lesson: { hasVideo: boolean; quizCount: number }, progress: { watched: boolean; quizAttempts: number }): boolean {
  if (!progress.watched) return false; // video ko'rilgan yoki matnli dars ochilgan
  if (lesson.quizCount > 0 && progress.quizAttempts === 0) return false;
  return true;
}

/** Darslar ketma-ket ochiladi: birinchisi doim, keyingisi oldingisi tugagach. */
export function unlockedFlags(done: boolean[]): boolean[] {
  return done.map((_, index) => index === 0 || done.slice(0, index).every(Boolean));
}

/** E'lon vaqti keldimi: imtihon kunidan `notifyDays` kun oldin (yoki undan keyin) va kuni hali o'tmagan. */
export function shouldAnnounce(examDate: string, notifyDays: number, today: string): boolean {
  return today <= examDate && addDays(examDate, -notifyDays) <= today;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Imtihongacha necha kun qolgani matni. */
export function daysLeftText(examDate: string, today: string): string {
  const diff = Math.round((Date.parse(`${examDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (diff <= 0) return 'bugun';
  if (diff === 1) return 'ertaga';
  return `${diff} kundan keyin`;
}
