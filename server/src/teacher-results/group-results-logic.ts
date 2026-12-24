/** CEFR darajalari tartibi (KPI qoidasida darajalar bo'lmasa ishlatiladi). */
const CEFR_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const norm = (value: string) => value.trim().toLowerCase().replace(',', '.');

/**
 * Natija minimal talabga yetadimi.
 * - minType bo'sh: istalgan natija yetadi.
 * - turi boshqa bo'lsa yetmaydi.
 * - daraja `order` (KPI qoidasidagi darajalar tartibi yoki CEFR) bo'yicha solishtiriladi, topilmasa son sifatida.
 */
export function meetsMinimum(
  rule: { minType: string | null; minLevel: string | null },
  result: { typeId: string; score: string },
  order: string[] = [],
): boolean {
  if (!rule.minType) return true;
  if (result.typeId !== rule.minType) return false;
  if (!rule.minLevel) return true;
  const levels = (order.length ? order : rule.minType === 'cefr' ? CEFR_ORDER : []).map(norm);
  const got = levels.indexOf(norm(result.score));
  const need = levels.indexOf(norm(rule.minLevel));
  if (got >= 0 && need >= 0) return got >= need;
  const a = Number.parseFloat(norm(result.score));
  const b = Number.parseFloat(norm(rule.minLevel));
  if (Number.isFinite(a) && Number.isFinite(b)) return a >= b;
  return norm(result.score) === norm(rule.minLevel);
}

/** Muddat tugashiga qolgan kun (bugun oxirgi kun bo'lsa 0, o'tgan bo'lsa manfiy). */
export function daysLeft(deadline: string, today: string): number {
  return Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}
