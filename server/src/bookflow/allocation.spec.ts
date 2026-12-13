import { describe, expect, it } from 'vitest';
import { allocatePayments, branchDebtCents } from './allocation.js';

const ship = (id: number, total: number, shippedAt = `2026-12-0${id}`, branchId = 'a') => ({ id, branchId, shippedAt, total });

describe('allocatePayments', () => {
  it('closes the oldest shipment first and carries the rest to the next', () => {
    const map = allocatePayments([ship(1, 100), ship(2, 200)], [{ branchId: 'a', paidOn: '2026-12-10', amount: 150 }]);
    expect(map.get(1)).toEqual({ paid: 100, paidAt: '2026-12-10' });
    expect(map.get(2)).toEqual({ paid: 50, paidAt: null });
  });

  it('dates a shipment by the payment that completed it', () => {
    const map = allocatePayments([ship(1, 100), ship(2, 100)], [
      { branchId: 'a', paidOn: '2026-12-10', amount: 60 },
      { branchId: 'a', paidOn: '2026-12-12', amount: 140 },
    ]);
    expect(map.get(1)?.paidAt).toBe('2026-12-12');
    expect(map.get(2)?.paidAt).toBe('2026-12-12');
  });

  it('keeps branches apart', () => {
    const map = allocatePayments([ship(1, 100, '2026-12-01', 'a'), ship(2, 100, '2026-12-02', 'b')], [{ branchId: 'a', paidOn: '2026-12-10', amount: 100 }]);
    expect(map.get(1)?.paidAt).toBe('2026-12-10');
    expect(map.get(2)).toEqual({ paid: 0, paidAt: null });
  });

  it('treats a free shipment as paid', () => {
    expect(allocatePayments([ship(1, 0)], []).get(1)).toEqual({ paid: 0, paidAt: '2026-12-01' });
  });

  it('survives cent rounding (0.1 + 0.2)', () => {
    const map = allocatePayments([ship(1, 0.3)], [{ branchId: 'a', paidOn: '2026-12-10', amount: 0.1 }, { branchId: 'a', paidOn: '2026-12-11', amount: 0.2 }]);
    expect(map.get(1)).toEqual({ paid: 0.3, paidAt: '2026-12-11' });
  });
});

describe('branchDebtCents', () => {
  it('is owed minus paid and never negative', () => {
    expect(branchDebtCents([100, 50.5], [20])).toBe(13050);
    expect(branchDebtCents([10], [20])).toBe(0);
  });
});
