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
