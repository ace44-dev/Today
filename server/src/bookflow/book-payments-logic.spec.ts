import { describe, expect, it } from 'vitest';
import { canDecidePayment, givableCents } from './book-payments-logic.js';

describe('book payment confirmation', () => {
  it('only the chosen receiver may confirm', () => {
    const toWarehouse = { status: 'pending', receiverKind: 'warehouse', receiverUserId: null };
    expect(canDecidePayment(toWarehouse, { sub: 16, role: 'warehouse' })).toBe(true);
    expect(canDecidePayment(toWarehouse, { sub: 68, role: 'chief_accountant' })).toBe(false);
    expect(canDecidePayment(toWarehouse, { sub: 17, role: 'branch' })).toBe(false);
    const toAccountant = { status: 'pending', receiverKind: 'accountant', receiverUserId: 23 };
    expect(canDecidePayment(toAccountant, { sub: 23, role: 'accountant' })).toBe(true);
    expect(canDecidePayment(toAccountant, { sub: 61, role: 'accountant' })).toBe(false);
    expect(canDecidePayment(toAccountant, { sub: 16, role: 'warehouse' })).toBe(false);
    const toChief = { status: 'pending', receiverKind: 'chief_accountant', receiverUserId: 68 };
    expect(canDecidePayment(toChief, { sub: 68, role: 'chief_accountant' })).toBe(true);
    expect(canDecidePayment(toChief, { sub: 1, role: 'superadmin' })).toBe(true);
  });

  it('a decided payment cannot be decided again', () => {
    expect(canDecidePayment({ status: 'confirmed', receiverKind: 'warehouse', receiverUserId: null }, { sub: 16, role: 'warehouse' })).toBe(false);
    expect(canDecidePayment({ status: 'rejected', receiverKind: 'warehouse', receiverUserId: null }, { sub: 1, role: 'superadmin' })).toBe(false);
  });

  it('pending money already handed over cannot be handed over twice', () => {
    expect(givableCents(1_015_000_00, 300_000_00)).toBe(715_000_00);
    expect(givableCents(100_00, 300_00)).toBe(0);
  });
});
