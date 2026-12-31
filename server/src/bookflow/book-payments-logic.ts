export type ReceiverKind = 'warehouse' | 'chief_accountant' | 'accountant';
export type PaymentStatus = 'pending' | 'confirmed' | 'rejected';

/** "Oldim"/"olmadim" ni faqat tanlangan oluvchi (yoki superadmin) bosadi va faqat bir marta. */
export function canDecidePayment(
  payment: { status: string; receiverKind: string; receiverUserId: number | null },
  actor: { sub: number; role: string },
): boolean {
  if (payment.status !== 'pending') return false;
  if (actor.role === 'superadmin') return true;
  if (payment.receiverKind === 'warehouse') return actor.role === 'warehouse';
  return actor.role === payment.receiverKind && payment.receiverUserId === actor.sub;
}

/** Yana qancha berish mumkin: qarzdan tasdiq kutayotgan (hali "oldim" bosilmagan) pul ayiriladi. */
export function givableCents(debtCents: number, pendingCents: number): number {
  return Math.max(debtCents - pendingCents, 0);
}
