/**
 * O'qituvchi va support teacher daromadi (sof funksiyalar, SQL yo'q).
 * Bir kunlik dars puli = kurs narxi ÷ 12,5. O'qituvchi o'quvchi KELGAN har dars uchun shundan o'sha
 * o'quvchiga belgilangan foizni oladi; kelmagan dars uchun olmaydi. O'sha darsni support o'tsa,
 * xuddi shu foiz supportga yoziladi.
 */
export const LESSONS_PER_MONTH = 12.5;

/** Bitta darsning qiymati (so'm, butun). */
export const lessonValue = (monthlyFee: number) => Math.round(Math.max(0, monthlyFee) / LESSONS_PER_MONTH);

/** Shu o'quvchining bitta darsi uchun o'qituvchi (yoki support) ulushi. */
export const lessonShare = (monthlyFee: number, pct: number) =>
  Math.round((Math.max(0, monthlyFee) / LESSONS_PER_MONTH) * (Math.min(100, Math.max(0, pct)) / 100));

export type EarningRow = {
  groupId: number | null; groupName: string; studentId: string; studentName: string;
  fee: number; pct: number; attended: number; missed: number;
};
export type EarningStudent = EarningRow & { perLesson: number; earned: number };
export type EarningGroup = { groupId: number | null; name: string; earned: number; students: EarningStudent[] };

/** Jurnal yozuvlaridan (o'quvchi bo'yicha yig'ilgan) guruhlar kesimida daromad. */
export function groupEarnings(rows: EarningRow[]): { groups: EarningGroup[]; total: number; attended: number; missed: number } {
  const groups = new Map<string, EarningGroup>();
  let total = 0, attended = 0, missed = 0;
  for (const row of rows) {
    const perLesson = lessonShare(row.fee, row.pct);
    const earned = perLesson * row.attended;
    const key = `${row.groupId ?? row.groupName}`;
    const group = groups.get(key) ?? { groupId: row.groupId, name: row.groupName, earned: 0, students: [] };
    group.students.push({ ...row, perLesson, earned });
    group.earned += earned;
    groups.set(key, group);
    total += earned; attended += row.attended; missed += row.missed;
  }
  return { groups: [...groups.values()], total, attended, missed };
}
