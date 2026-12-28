/** 7-blok: sifat va support uchun sof funksiyalar. */

export type Answer = 'no' | 'yes';
export type ScoreKey = 'behaviour' | 'homework' | 'understanding' | 'memorization';
export const SCORE_KEYS: ScoreKey[] = ['behaviour', 'homework', 'understanding', 'memorization'];
const SCORE_LABEL: Record<ScoreKey, string> = { behaviour: 'xulq', homework: 'uy vazifasi', understanding: 'tuşuniş', memorization: 'yodlaş' };
/** Belgilash uchun kamida shuncha javob kerak. */
export const MIN_RESPONSES = 5;
export const MAX_AI_TASKS = 10;

/** TypeORM: `UPDATE ... RETURNING` natijasi `[rows, count]` bo'lib keladi. */
export function updatedRows<T>(res: unknown): T[] {
  return (Array.isArray(res) && Array.isArray(res[0]) ? res[0] : res) as T[];
}

/** Sana (YYYY-MM-DD) haftasining dushanbasi. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const shift = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - shift);
  return d.toISOString().slice(0, 10);
}

export function isAnswer(v: unknown): v is Answer {
  return v === 'no' || v === 'yes';
}

/** Javoblar ixtiyoriy: savolni o'tkazib yuborsa bo'ladi, lekin kamida bittasiga javob kerak; begona savol bo'lmaydi. */
export function validateAnswers(questionIds: number[], answers: unknown): Record<number, Answer> {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new Error('Javoblar kerak');
  const raw = answers as Record<string, unknown>;
  const ids = new Set(questionIds.map(String));
  for (const key of Object.keys(raw)) if (!ids.has(key)) throw new Error('Notögri savol');
  const out: Record<number, Answer> = {};
  for (const id of questionIds) {
    const v = raw[String(id)];
    if (v === undefined || v === null) continue;
    if (!isAnswer(v)) throw new Error('Javob faqat «Ha» yoki «Yöq»');
    out[id] = v;
  }
  if (!Object.keys(out).length) throw new Error('Kamida bitta savolga javob bering');
  return out;
}

export const COMMENT_MAX = 1000;

/** O'quvchi yozgan shikoyat yoki fikr: bo'sh bo'lsa null, qatorlar ichidagi ortiqcha bo'shliqlar va 2 tadan ortiq bo'sh qator olib tashlanadi. */
export function cleanComment(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw.split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return text ? text.slice(0, COMMENT_MAX) : null;
}

/** O'quvchi xohlagan payt yozgan fikr: so'rovnoma emas, shuning uchun ref_id har safar yangi (`free:` bilan boshlanadi, 40 belgidan oshmaydi). */
export function freeCommentRef(now: Date, nonce: string): string {
  return `free:${now.getTime().toString(36)}:${nonce}`.slice(0, 40);
}

/** O'quvchi bir kunda shuncha fikr yozishi mumkin (spamdan himoya). */
export const FREE_COMMENTS_PER_DAY = 5;

/** Smena vaqtidagi butun 1 soatlik support slotlari: boshlanish yuqoriga, tugash pastga yaxlitlanadi. */
export function shiftSlotHours(start: string | null, end: string | null): { startHour: number; endHour: number } | null {
  if (!start || !end) return null;
  const [sh, sm] = start.split(':').map(Number);
  const [eh] = end.split(':').map(Number);
  const startHour = sh + (sm > 0 ? 1 : 0);
  return { startHour, endHour: Math.max(startHour, eh) };
}

/** Support sloti ochiqmi: hafta kuni (1 = dushanba … 7 = yakshanba) va [start, end) soat oralig'i. */
export function slotOpen(s: { weekdays: number[]; startHour: number; endHour: number }, date: string, hour: number): boolean {
  const day = ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
  return s.weekdays.includes(day) && hour >= s.startHour && hour < s.endHour;
}

export function lowScores(r: Partial<Record<ScoreKey, number | null>>): ScoreKey[] {
  return SCORE_KEYS.filter((k) => typeof r[k] === 'number' && (r[k] as number) <= 2);
}

/** AI ishlamaganda qoida bo'yicha topshiriq. */
export function fallbackTask(studentName: string, low: ScoreKey[]): { title: string; description: string } {
  const what = low.map((k) => SCORE_LABEL[k]).join(', ');
  return {
    title: `Qöşimça topşiriq: ${studentName}`.slice(0, 150),
    description: `Haftalik sörovnomada past baho: ${what}. Öquvçi bilan alohida işlang, kerak bölsa ota-onasi bilan gaplaşing va keyingi hafta natijani yozing.`,
  };
}

/** AI javobidan `{tasks:[{studentId,title,description}]}` ni oladi; faqat ruxsat etilgan o'quvchilar. */
export function parseAiTasks(text: string, allowedStudentIds: number[]): Array<{ studentId: number; title: string; description: string }> | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let data: unknown;
  try { data = JSON.parse(text.slice(start, end + 1)); } catch { return null; }
  const tasks = (data as { tasks?: unknown })?.tasks;
  if (!Array.isArray(tasks)) return null;
  const allowed = new Set(allowedStudentIds);
  const out: Array<{ studentId: number; title: string; description: string }> = [];
  for (const t of tasks) {
    const row = t as { studentId?: unknown; title?: unknown; description?: unknown };
    const id = Number(row.studentId);
    if (!allowed.has(id) || typeof row.title !== 'string' || typeof row.description !== 'string') continue;
    const title = row.title.trim().slice(0, 150);
    const description = row.description.trim().slice(0, 1000);
    if (!title || !description) continue;
    out.push({ studentId: id, title, description });
    if (out.length >= MAX_AI_TASKS) break;
  }
  return out;
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Hafta tugagach 2 kun (dushanba, seshanba) imtiyoz: shu vaqtgacha o'tgan hafta ham to'ldiriladi. */
export const GRACE_DAYS = 2;

/** To'ldirish mumkin bo'lgan haftalar: joriy va imtiyoz ichida bo'lsa o'tgan hafta. */
export function editableWeeks(today: string): string[] {
  const current = weekStart(today);
  const prev = addDaysIso(current, -7);
  return weekClosed(prev, today) ? [current] : [current, prev];
}

/** Hafta yopildimi (imtiyoz tugadi): shundan keyin to'ldirilmagani jarima va AI topshiriq. */
export function weekClosed(week: string, today: string): boolean {
  return today >= addDaysIso(week, 7 + GRACE_DAYS);
}

/** AI topshiriq tushiriladigan hafta: o'tgan hafta, imtiyoz tugagandan keyin. */
export function aiWeek(today: string): string | null {
  const prev = addDaysIso(weekStart(today), -7);
  return weekClosed(prev, today) ? prev : null;
}

/** Hafta qaysi oyning oyligiga tegishli: tugagan kuni (yakshanba) bo'yicha. */
export function weekMonth(week: string): string {
  return addDaysIso(week, 6).slice(0, 7);
}
