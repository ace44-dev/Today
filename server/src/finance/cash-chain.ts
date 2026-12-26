/**
 * Kassa zanjiri: moliyachi (va boshqa pul ushlovchilar) → bosh moliyachi → Yoshulli (superadmin).
 * Faol bosh moliyachi bo'lmasa, pul to'g'ridan-to'g'ri Yoshulliga topshiriladi (pul yo'lda qolib ketmasligi uchun).
 */
export type HandoverTarget = 'chief_accountant' | 'superadmin';

export function handoverTargets(fromRole: string, hasChief: boolean): HandoverTarget[] {
  if (fromRole === 'chief_accountant' || !hasChief) return ['superadmin'];
  return ['chief_accountant'];
}
