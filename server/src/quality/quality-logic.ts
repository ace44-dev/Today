/** 7-blok: sifat va support uchun sof funksiyalar. */

export type Answer = 'no' | 'yes' | 'yes2';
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
  return v === 'no' || v === 'yes' || v === 'yes2';
}

/** Har savolga javob bo'lishi va begona savol bo'lmasligi shart. */
export function validateAnswers(questionIds: number[], answers: unknown): Record<number, Answer> {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) throw new Error('Javoblar kerak');
  const raw = answers as Record<string, unknown>;
  const ids = new Set(questionIds.map(String));
  for (const key of Object.keys(raw)) if (!ids.has(key)) throw new Error('Notögri savol');
  const out: Record<number, Answer> = {};
  for (const id of questionIds) {
    const v = raw[String(id)];
    if (!isAnswer(v)) throw new Error('Hamma savolga javob bering');
    out[id] = v;
  }
  return out;
}

/** "Ha, 2+ marta" javoblarining hamma javoblardagi ulushi (butun foiz). */
export function yes2Share(rows: Array<{ no: number; yes: number; yes2: number }>): number {
  const total = rows.reduce((s, r) => s + r.no + r.yes + r.yes2, 0);
  if (!total) return 0;
  return Math.round((rows.reduce((s, r) => s + r.yes2, 0) / total) * 100);
}

export function flagged(input: { responses: number; yes2Pct: number; thresholdPct: number }): boolean {
  return input.responses >= MIN_RESPONSES && input.thresholdPct > 0 && input.yes2Pct >= input.thresholdPct;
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
