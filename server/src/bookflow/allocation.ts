/** Pul yoziladigan eng kichik birlik (tiyin). Floatdagi xatolikdan qochish uchun hamma narsa shu birlikda taqqoslanadi. */
export const cents = (value: number) => Math.round(value * 100);

export type AllocShipment = { id: number; branchId: string; shippedAt: string; total: number };
export type AllocPayment = { branchId: string; paidOn: string; amount: number };
export type Allocation = { paid: number; paidAt: string | null };

/**
 * Filial topshirgan pulni eng eski yubormadan boshlab taqsimlaydi (FIFO).
 * Yuborma to'liq yopilgan bo'lsa `paidAt` — uni yopgan to'lov sanasi (summasi 0 bo'lgan yuborma yuborilgan kuni yopiq hisoblanadi).
 */
export function allocatePayments(shipments: AllocShipment[], payments: AllocPayment[]): Map<number, Allocation> {
  const result = new Map<number, Allocation>();
  const branches = new Set(shipments.map((shipment) => shipment.branchId));
  for (const branchId of branches) {
    const own = shipments
      .filter((shipment) => shipment.branchId === branchId)
      .sort((a, b) => a.shippedAt.localeCompare(b.shippedAt) || a.id - b.id);
    const pays = payments
      .filter((payment) => payment.branchId === branchId)
      .sort((a, b) => a.paidOn.localeCompare(b.paidOn));
    // Kumulyativ: pays[i] qo'shilgandan keyingi jami topshirilgan pul.
    const running: { total: number; paidOn: string }[] = [];
    let sum = 0;
    for (const payment of pays) {
      sum += cents(payment.amount);
      running.push({ total: sum, paidOn: payment.paidOn });
    }
    const handedOver = sum;
    let before = 0;
    for (const shipment of own) {
      const total = cents(shipment.total);
      const after = before + total;
      const paid = Math.min(Math.max(handedOver - before, 0), total);
      let paidAt: string | null = null;
      if (total === 0) paidAt = shipment.shippedAt;
      else if (handedOver >= after) paidAt = running.find((step) => step.total >= after)?.paidOn ?? null;
      result.set(shipment.id, { paid: paid / 100, paidAt });
      before = after;
    }
  }
  return result;
}

/** Filialning joriy qarzi: yuborma narxlari yig'indisi − topshirilgan pul (manfiy bo'lmaydi). */
export function branchDebtCents(shipmentTotals: number[], paymentAmounts: number[]): number {
  const owed = shipmentTotals.reduce((sum, value) => sum + cents(value), 0);
  const paid = paymentAmounts.reduce((sum, value) => sum + cents(value), 0);
  return Math.max(owed - paid, 0);
}
