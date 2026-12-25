/** Telefonning oxirgi 9 raqami (998 kodisiz) — solishtirish uchun. */
export function phoneKey(phone: string | null | undefined): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

const norm = (value: string) => value.toLowerCase().replace(/[ʻʼ'`‘’]/g, '').replace(/\s+/g, ' ').trim();

/** Lead ismi o'quvchining to'liq ismida bormi (familiya-ism tartibi farq qilishi mumkin). */
export function nameMatches(lead: { firstName: string; lastName: string }, fullName: string): boolean {
  const full = norm(fullName);
  const first = norm(lead.firstName);
  if (!first || !full.split(' ').includes(first)) return false;
  const last = norm(lead.lastName);
  return !last || full.includes(last.slice(0, Math.max(3, last.length - 2)));
}

export type LeadCandidate = { id: number; firstName: string; lastName: string; phoneKey: string };

/**
 * Ro'yxatdan o'tgan o'quvchiga mos lead (tug'ilgan sanasi bir xil nomzodlar orasidan):
 * ism mos kelgan yagona lead, bo'lmasa telefoni mos kelgan yagona lead. Bir nechta bo'lsa — aniq emas (menejer/superadmin tanlaydi).
 */
export function pickLead(candidates: LeadCandidate[], student: { fullName: string; phones: string[] }): { leadId: number | null; ambiguous: boolean } {
  if (candidates.length === 0) return { leadId: null, ambiguous: false };
  const phones = new Set(student.phones.map(phoneKey).filter((key) => key.length === 9));
  const byName = candidates.filter((lead) => nameMatches(lead, student.fullName));
  if (byName.length === 1) return { leadId: byName[0].id, ambiguous: false };
  const pool = byName.length > 1 ? byName : candidates;
  const byPhone = pool.filter((lead) => phones.has(lead.phoneKey));
  if (byPhone.length === 1) return { leadId: byPhone[0].id, ambiguous: false };
  return { leadId: null, ambiguous: byName.length > 1 || byPhone.length > 1 };
}

/** Birinchi oylik to'lov summasi: guruhlar bo'yicha narxlardan eng kichigi (0 va bo'shlar tashlanadi); guruh yo'q bo'lsa null. */
export function firstMonthRequired(fees: Array<number | null | undefined>): number | null {
  const valid = fees.map(Number).filter((fee) => Number.isFinite(fee) && fee > 0);
  return valid.length ? Math.min(...valid) : null;
}

/** Birinchi oylik to'langanmi: jami to'lov kerakli summadan kam emas (yarim so'm yaxlitlash). */
export function firstMonthPaid(paid: number, required: number | null): boolean {
  return required !== null && required > 0 && paid + 0.5 >= required;
}

/** Kampaniya havolasi uchun qisqa kod. */
export function makeSlug(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let slug = '';
  for (let i = 0; i < 7; i += 1) slug += alphabet[Math.floor(Math.random() * alphabet.length)];
  return slug;
}
