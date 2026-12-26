export type PartnerKind = 'student' | 'staff' | 'outside';

/** Hamkor turi: o'quvchi hisobi, xodim hisobi yoki tizimda hisobi yo'q tashqi odam. */
export function partnerKind(user: { role: string } | null, isStudent: boolean): PartnerKind {
  if (isStudent || user?.role === 'student') return 'student';
  return user ? 'staff' : 'outside';
}

/**
 * Lid o'quvchi bo'lib birinchi oyni to'laganda hamkorga yoziladigan summa (0 = yozilmaydi).
 * Aldashga qarshi: o'zini o'zi chaqirgan (o'quvchi o'zi, telefon raqami bir xil — o'z farzandi) yoki
 * shu lidning sotuvchisi bo'lgan hamkorga yozilmaydi.
 */
export function partnerRewardFor(
  lead: { partnerId: number | null; studentId: string | null; phones?: readonly string[]; assigneeId?: number | null },
  partner: { id: number; studentId: string | null; userId?: number | null; phones?: readonly string[] } | null,
  reward: number,
): number {
  if (!lead.partnerId || !partner || partner.id !== lead.partnerId || !(reward > 0)) return 0;
  if (partner.studentId && lead.studentId && partner.studentId === lead.studentId) return 0;
  if (partner.userId && lead.assigneeId && partner.userId === lead.assigneeId) return 0;
  const own = new Set((partner.phones ?? []).filter((p) => p && p.length >= 9));
  if ((lead.phones ?? []).some((p) => own.has(p))) return 0;
  return Math.round(reward);
}
