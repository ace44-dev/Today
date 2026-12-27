/** Hamkor boti uchun sof hisoblar: karta raqami, hamyon, summa va havola. */

/** Uzcard/Humo/Visa karta raqami: aynan 16 ta raqam (bo'sh joy va chiziq tashlanadi). */
export function cardDigits(text: string): string | null {
  const digits = text.replace(/[\s-]/g, '');
  return /^\d{16}$/.test(digits) ? digits : null;
}

export function maskCard(digits: string): string {
  return `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;
}

export type WalletRow = { amount: number; paidAt: string | Date | null };
export type Wallet = { earned: number; paid: number; balance: number };

export function walletOf(rows: WalletRow[]): Wallet {
  const earned = rows.reduce((sum, row) => sum + Number(row.amount), 0);
  const paid = rows.filter((row) => row.paidAt).reduce((sum, row) => sum + Number(row.amount), 0);
  return { earned, paid, balance: earned - paid };
}

export function formatSum(value: number): string {
  return `${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} söm`;
}

/** Sayt manzili `PUBLIC_SITE_URL` dan; berilmasa asosiy domen. Lid formasi `?h=` bilan hamkorni taniydi. */
export function partnerSiteLink(siteUrl: string | undefined, slug: string): string {
  const base = (siteUrl?.trim() || 'https://todaytalim.uz').replace(/\/+$/, '');
  return `${base}/kurs?h=${encodeURIComponent(slug)}`;
}

/** Yoshulli hamkorga alohida summa qo'ygan bo'lsa o'sha (0 ham), aks holda umumiy summa. */
export function effectiveReward(override: number | null | undefined, global: number): number {
  return override === null || override === undefined ? global : Number(override);
}

export type PartnerLeadStage = 'new' | 'contacting' | 'rejected' | 'visited' | 'enrolled' | 'paid';
const CONTACTING = ['no_answer', 'callback', 'interested', 'visit_planned', 'missed'];

/** Hamkor ilovasidagi lid bosqichi: eng oldinga borgan qadam ko'rsatiladi. */
export function partnerLeadStage(lead: { status: string; visitedAt: unknown; studentId: unknown; rewarded: boolean }): PartnerLeadStage {
  if (lead.rewarded) return 'paid';
  if (lead.studentId) return 'enrolled';
  if (lead.visitedAt) return 'visited';
  if (lead.status === 'rejected') return 'rejected';
  if (CONTACTING.includes(lead.status)) return 'contacting';
  return 'new';
}
