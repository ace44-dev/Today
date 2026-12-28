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

export type LeadCandidate = { id: number; firstName: string; lastName: string; phoneKey: string; extraKey?: string | null };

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
  const byPhone = pool.filter((lead) => phones.has(lead.phoneKey) || (lead.extraKey ? phones.has(lead.extraKey) : false));
  if (byPhone.length === 1) return { leadId: byPhone[0].id, ambiguous: false };
  return { leadId: null, ambiguous: byName.length > 1 || byPhone.length > 1 };
}

/**
 * Tug'ilgan sanasi yozilmagan lead (masalan hamkor anketasidan): adashmaslik uchun ism ham, telefon ham mos kelgan
 * yagona lead olinadi. Egizaklar bitta raqamda bo'lsa, ism ajratadi.
 */
export function pickUndatedLead(candidates: LeadCandidate[], student: { fullName: string; phones: string[] }): { leadId: number | null; ambiguous: boolean } {
  const phones = new Set(student.phones.map(phoneKey).filter((key) => key.length === 9));
  const both = candidates.filter((lead) => nameMatches(lead, student.fullName) && (phones.has(lead.phoneKey) || (lead.extraKey ? phones.has(lead.extraKey) : false)));
  return both.length === 1 ? { leadId: both[0].id, ambiguous: false } : { leadId: null, ambiguous: both.length > 1 };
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

/** Qo'ng'iroq o'tkazib yuborilganmi: belgilangan vaqtdan `graceMin` daqiqa o'tdi, holat ochiq va shu vaqt uchun jarima hali yozilmagan. */
export function isMissedCall(lead: { status: string; callbackAt: Date | null; missedFor: Date | null }, now: Date, graceMin: number): boolean {
  if (!lead.callbackAt || !['callback', 'interested', 'no_answer'].includes(lead.status)) return false;
  if (lead.missedFor && lead.missedFor.getTime() === lead.callbackAt.getTime()) return false;
  return now.getTime() - lead.callbackAt.getTime() > graceMin * 60_000;
}

/** Voronka: ariza → markazga keldi → birinchi oyni to'ladi / to'lamay ketdi. Har lid bir marta sanaladi. */
export function funnelCounts(rows: { status: string; visitedAt: unknown; studentId: unknown; firstPaid: boolean; leftEarly: boolean }[]): { leads: number; came: number; paid: number; leftEarly: number } {
  let came = 0; let paid = 0; let leftEarly = 0;
  for (const row of rows) {
    if (row.visitedAt || row.studentId) came += 1;
    if (row.studentId && row.firstPaid) paid += 1;
    else if (row.studentId && row.leftEarly) leftEarly += 1;
  }
  return { leads: rows.length, came, paid, leftEarly };
}

/** Uchrashuv belgilangan lid shu sotuvchida necha kun turadi; shu muddatda markazda ro'yxatdan o'tmasa umumiy bazaga qaytadi. */
export const LOCK_DAYS = 10;

export function lockExpired(lockedAt: Date | null, now: Date, days = LOCK_DAYS): boolean {
  return lockedAt !== null && now.getTime() - lockedAt.getTime() >= days * 86_400_000;
}

/** Sotuvchi umumiy bazadagi (egasiz) va o'zining lidida ishlaydi; boshqa sotuvchiga qulflangan lidga tegmaydi. */
export function canWorkOn(lead: { assigneeId: number | null }, actor: { sub: number; role: string }): boolean {
  return actor.role !== 'sales' || lead.assigneeId === null || lead.assigneeId === actor.sub;
}

/** Sotuvchi KPI'si birinchi haqiqiy to'lovda yoziladi: oz bo'lsa ham, bo'lib to'lasa ham. */
export const firstPaymentMade = (paid: number) => paid > 0;
