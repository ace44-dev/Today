import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { PartnersService } from './partners.service.js';

function make(balance: number) {
  const query = vi.fn(async (sql: string) => (sql.includes('SELECT amount') ? [{ amount: 50000 }] : [{ id: 1 }]));
  const finance = { cashOf: vi.fn(async () => ({ balance })) };
  const svc = new PartnersService({ query } as never, finance as never);
  return { svc, query, finance };
}

describe('payReward cash chain', () => {
  it('refuses a cash payout larger than the accountant cash balance', async () => {
    const { svc, query } = make(10000);
    await expect(svc.payReward(1, { sub: 7, role: 'accountant' } as never, 'cash')).rejects.toBeInstanceOf(BadRequestException);
    expect(query.mock.calls.some(([sql]) => String(sql).includes('UPDATE sales_partner_rewards'))).toBe(false);
  });
  it('pays cash when the balance covers it', async () => {
    const { svc } = make(80000);
    await expect(svc.payReward(1, { sub: 7, role: 'accountant' } as never, 'cash')).resolves.toEqual({ ok: true });
  });
  it('does not check the cash box for a card payout or for superadmin', async () => {
    const a = make(0); await expect(a.svc.payReward(1, { sub: 7, role: 'accountant' } as never, 'card')).resolves.toEqual({ ok: true });
    const b = make(0); await expect(b.svc.payReward(1, { sub: 1, role: 'superadmin' } as never, 'cash')).resolves.toEqual({ ok: true });
    expect(a.finance.cashOf).not.toHaveBeenCalled(); expect(b.finance.cashOf).not.toHaveBeenCalled();
  });
});
