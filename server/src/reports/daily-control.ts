import { retentionPassed, retentionPercent } from '../kpi/retention.js';

export type RetentionSummary = { total: number; retained: number; percent: number | null; threshold: number; passed: boolean };

/** Menejerlar bo'yicha saqlab qolish natijalarini bitta umumiy foizga jamlaydi (o'quvchilar soniga nisbatan). */
export function combineRetention(results: Array<{ total: number; retained: number }>, threshold: number): RetentionSummary {
  const total = results.reduce((sum, row) => sum + row.total, 0);
  const retained = results.reduce((sum, row) => sum + row.retained, 0);
  const percent = retentionPercent({ total, retained, left: 0, unpaid: 0 });
  return { total, retained, percent, threshold, passed: retentionPassed(percent, threshold) };
}
