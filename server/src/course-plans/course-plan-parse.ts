export const MAX_UNITS = 300;
export const MAX_TITLE = 240;

/** howToTeach / doneCriteria: examiner yozadi (qanday o'tiladi, qachon o'tilgan hisoblanadi). */
export type UnitInput = { id?: number; title: string; level: number | null; howToTeach?: string; doneCriteria?: string };
const MAX_GUIDE = 4000;

const clean = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');
const titleKey = (title: string) => title.toLowerCase().replace(/\s+/g, ' ').trim();
const TITLE_HEADER = /^(mavzu|mavzular|topic|topics|unit|units|nomi|title|dars|lesson)\b/i;
const LEVEL_HEADER = /^(daraja|level)\b/i;
const SKIP_HEADER = /^(№|#|t\/r|n|no|raqam|sana|date|soat|hours?|homework|uy vazifasi)$/i;

function levelOf(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(clean(value));
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
}

/** Tahrirlagichdan yoki fayldan kelgan mavzularni tozalaydi: bo'shlarini tashlaydi, uzunligini cheklaydi. */
export function normalizeUnits(raw: unknown): UnitInput[] {
  if (!Array.isArray(raw)) throw new Error('Mavzular röyxati notöğri.');
  const units: UnitInput[] = [];
  for (const item of raw as { id?: unknown; title?: unknown; level?: unknown; howToTeach?: unknown; doneCriteria?: unknown }[]) {
    const title = clean(item?.title);
    if (!title) continue;
    if (title.length > MAX_TITLE) throw new Error(`Mavzu nomi ${MAX_TITLE} belgidan oşmasin.`);
    const id = Number.isInteger(item.id) && (item.id as number) > 0 ? (item.id as number) : undefined;
    const guide = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_GUIDE) : undefined);
    units.push({ ...(id ? { id } : {}), title, level: levelOf(item.level), howToTeach: guide(item.howToTeach), doneCriteria: guide(item.doneCriteria) });
  }
  if (units.length === 0) throw new Error('Kamida bitta mavzu kerak.');
  if (units.length > MAX_UNITS) throw new Error(`Mavzular ${MAX_UNITS} tadan oşmasin.`);
  return units;
}

/**
 * Jadval qatorlaridan (Excel) mavzular ro'yxatini chiqaradi.
 * Sarlavha qatori bo'lsa ("Mavzu", "Daraja") ustunlar shu bo'yicha olinadi, aks holda har qatorning birinchi matnli katagi.
 */
export function unitsFromRows(rows: string[][]): UnitInput[] {
  let titleCol = -1;
  let levelCol = -1;
  let start = 0;
  for (let i = 0; i < Math.min(rows.length, 10); i += 1) {
    const cells = rows[i].map(clean);
    const t = cells.findIndex((c) => TITLE_HEADER.test(c));
    if (t >= 0) {
      titleCol = t;
      levelCol = cells.findIndex((c) => LEVEL_HEADER.test(c));
      start = i + 1;
      break;
    }
  }
  const out: { title: string; level: number | null }[] = [];
  for (const row of rows.slice(start)) {
    const cells = row.map(clean);
    let title = '';
    if (titleCol >= 0) title = cells[titleCol] ?? '';
    else title = cells.find((c) => c.length >= 3 && /\p{L}{2}/u.test(c) && !SKIP_HEADER.test(c)) ?? '';
    if (!title || title.length < 2) continue;
    if (out.length > 0 && titleKey(out[out.length - 1].title) === titleKey(title)) continue;
    out.push({ title, level: levelCol >= 0 ? levelOf(cells[levelCol]) : null });
  }
  return normalizeUnits(out);
}

/**
 * Qayta yuklashda mavzularning eski id si saqlanadi (jurnalga ulanishlari yo'qolmasin):
 * id si bor va mavjud bo'lsa o'sha, bo'lmasa nomi bir xil bo'sh mavzu olinadi.
 */
export function matchExistingIds(existing: { id: number; title: string }[], incoming: UnitInput[]): UnitInput[] {
  const known = new Set(existing.map((unit) => unit.id));
  const claimed = new Set<number>();
  const prepared = incoming.map((unit) => {
    if (unit.id && known.has(unit.id) && !claimed.has(unit.id)) {
      claimed.add(unit.id);
      return unit;
    }
    const { id: _ignored, ...rest } = unit;
    void _ignored;
    return rest as UnitInput;
  });
  const free = new Map<string, number[]>();
  for (const unit of existing) {
    if (claimed.has(unit.id)) continue;
    const key = titleKey(unit.title);
    free.set(key, [...(free.get(key) ?? []), unit.id]);
  }
  return prepared.map((unit) => {
    if (unit.id) return unit;
    const id = free.get(titleKey(unit.title))?.shift();
    return id ? { ...unit, id } : unit;
  });
}
