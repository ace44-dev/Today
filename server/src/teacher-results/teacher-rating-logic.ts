/** O'qituvchi reytingi: o'quvchining uy vazifasi testidagi 1-urinish natijasi bo'yicha. */
export type Grade = 'chala' | 'orta' | 'alo';

/** Reytingda o'rtacha hisobga olinishi uchun kamida shuncha 1-urinish kerak (bitta tasodifiy test reytingni buzmasin). */
export const MIN_ATTEMPTS = 5;
/** Guruhning 1-urinish o'rtachasi shundan past bo'lsa, mavzu guruh bilan qayta o'tiladi. */
export const GROUP_RETAKE_BELOW = 80;

export const GRADE_LABEL: Record<Grade, string> = { chala: 'Chala ötgan', orta: 'Örta darajada', alo: 'A’lo darajada' };

/** <50 chala, 50–80 o'rta, >80 a'lo. */
export function firstAttemptGrade(percent: number | null): Grade | null {
  if (percent === null || !Number.isFinite(percent)) return null;
  if (percent < 50) return 'chala';
  if (percent <= 80) return 'orta';
  return 'alo';
}

export function groupNeedsRetake(groupAvg: number): boolean {
  return groupAvg < GROUP_RETAKE_BELOW;
}

export interface RatingRow {
  teacherId: number; fullName: string; filialName: string | null;
  groups: number; students: number; firstAvg: number | null; attempts: number;
}
export interface RankedRow extends RatingRow { rank: number; grade: Grade | null; counted: boolean }

/**
 * Tartib: kamida MIN_ATTEMPTS urinishi bor o'qituvchilar 1-urinish o'rtachasi bo'yicha oldinda,
 * qolganlari (testi kam yoki yo'q) ulardan keyin; teng bo'lsa ko'p o'quvchi, keyin ko'p guruh.
 */
export function rankTeachers(rows: RatingRow[]): RankedRow[] {
  const counted = (r: RatingRow) => r.firstAvg !== null && r.attempts >= MIN_ATTEMPTS;
  return [...rows]
    .sort((a, b) => {
      const ca = counted(a), cb = counted(b);
      if (ca !== cb) return ca ? -1 : 1;
      if (ca && cb && a.firstAvg !== b.firstAvg) return (b.firstAvg as number) - (a.firstAvg as number);
      return b.students - a.students || b.groups - a.groups || a.fullName.localeCompare(b.fullName);
    })
    .map((r, i) => ({ ...r, rank: i + 1, grade: firstAttemptGrade(r.firstAvg), counted: counted(r) }));
}

/** Oy (yoki yil) o'qituvchisi: birinchi o'rindagi, faqat o'quvchisi bor bo'lsa. */
export function pickTeacherOfPeriod(ranked: RankedRow[]): RankedRow | null {
  const top = ranked[0];
  // Test natijasi (1-urinish) bo'lmasa g'olib yo'q: faqat o'quvchi soni bilan tanlanmaydi.
  return top && top.students > 0 && top.counted ? top : null;
}
