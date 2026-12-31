import type { FineKind } from './hr-payroll-logic.js';

/** Jarima turlarining xodimga ko'rinadigan nomlari (veb, Telegram va xabarlarda bir xil). */
export const FINE_LABEL: Record<FineKind, string> = {
  late: 'Kechikiş',
  leave: 'Ortiqça ta’til',
  exam: 'Oylik fan imtihoni',
  absent: 'Ruxsatsiz kelmaslik',
  course: 'Yo‘riqnoma imtihoni',
  early: 'Erta ketiş',
  break: 'Tanaffusdan kech qaytiş',
  no_checkout: 'Çiqiş belgilanmagan',
  permit: 'Ruxsat bilan kelmaslik',
  lesson: 'Darsga keçikiş yoki filialdan taşqarida tugatiş',
  weekly_review: 'Haftalik sörovnoma töldirilmadi',
  task: 'Vazifa muddatida bajarilmadi',
};

export type FineIncrease = { kind: FineKind; added: number };

/** Qayta hisobda qaysi jarimalar oshdi (kamaygan, o'zgarmagan va HR bekor qilganlar xabar qilinmaydi). */
export function fineIncreases(prev: Partial<Record<FineKind, number>>, next: Partial<Record<FineKind, number>>, waived: FineKind[] = []): FineIncrease[] {
  const out: FineIncrease[] = [];
  for (const kind of Object.keys(next) as FineKind[]) {
    if (waived.includes(kind)) continue;
    const added = Math.round((next[kind] ?? 0) - (prev[kind] ?? 0));
    if (added > 0) out.push({ kind, added });
  }
  return out;
}

export function fineMessage(items: FineIncrease[], details: Partial<Record<FineKind, string>>): string {
  const lines = items.map((item) => `• ${FINE_LABEL[item.kind]}: −${item.added.toLocaleString('ru-RU')} söm${details[item.kind] ? ` (${details[item.kind]})` : ''}`);
  return `Sizga jarima yozildi:\n${lines.join('\n')}\nNotöğri bölsa, HRga murojaat qiling.`;
}
