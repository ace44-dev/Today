import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import { awardKpi, levelAmount, recordKpi, resultKpiThousands } from './kpi-rules.js';

function fakeDb() {
  const calls: { sql: string; params: unknown[] }[] = [];
  const db = { query: async (sql: string, params: unknown[]) => { calls.push({ sql, params }); return []; } } as unknown as DataSource;
  return { db, calls };
}

describe('awardKpi', () => {
  it('uuid raqamli ishni matn sifatida yozadi va faqat qoidadagi rolga beradi', async () => {
    const { db, calls } = fakeDb();
    await awardKpi(db, { userId: 4, ruleKey: 'deal_agreed', refType: 'deal', refId: '3f2c0a1e-1111-4222-8333-444455556666', label: 'Rahimov Jasur' });
    expect(calls).toHaveLength(1);
    expect(calls[0].params).toEqual([4, 'deal_agreed', 'deal', '3f2c0a1e-1111-4222-8333-444455556666', 'Rahimov Jasur']);
    expect(calls[0].sql).toContain('u.role = r.role');
    expect(calls[0].sql).toContain('r.active AND r.amount > 0');
  });
});

describe('recordKpi', () => {
  it('vazifa KPI\'sini musbat, jarimani manfiy summa bilan yozadi', async () => {
    const { db, calls } = fakeDb();
    await recordKpi(db, { userId: 7, ruleKey: 'task', amount: 50000, refType: 'task', refId: 3, label: 'Hisobot' });
    await recordKpi(db, { userId: 7, ruleKey: 'penalty', amount: -20000, refType: 'penalty', refId: 9, label: 'Kechikdi' });
    expect(calls).toHaveLength(2);
    expect(calls[0].params).toEqual([7, 'task', 50000, 'task', 3, 'Hisobot']);
    expect(calls[1].params).toEqual([7, 'penalty', -20000, 'penalty', 9, 'Kechikdi']);
    expect(calls[0].sql).toContain('ON CONFLICT (rule_key, ref_type, ref_id) DO NOTHING');
  });
  it('0 yoki kasr summa yozilmaydi', async () => {
    const { db, calls } = fakeDb();
    await recordKpi(db, { userId: 1, ruleKey: 'task', amount: 0, refType: 'task', refId: 1, label: 'x' });
    await recordKpi(db, { userId: 1, ruleKey: 'task', amount: 10.5, refType: 'task', refId: 2, label: 'x' });
    expect(calls).toHaveLength(0);
  });
  it('izoh 300 belgidan oshmaydi', async () => {
    const { db, calls } = fakeDb();
    await recordKpi(db, { userId: 1, ruleKey: 'task', amount: 1000, refType: 'task', refId: 1, label: 'a'.repeat(500) });
    expect((calls[0].params[5] as string).length).toBe(300);
  });
});

describe('resultKpiThousands', () => {
  it('so‘mni ming so‘mga yaxlitlaydi', () => {
    expect(resultKpiThousands(10000)).toBe(10);
    expect(resultKpiThousands(12500)).toBe(13);
    expect(resultKpiThousands(3000)).toBe(3);
  });
  it('0 yoki manfiy bo‘lsa 0', () => {
    expect(resultKpiThousands(0)).toBe(0);
    expect(resultKpiThousands(-5000)).toBe(0);
  });
});

describe('levelAmount', () => {
  const levels = [{ label: 'B1', amount: 8000 }, { label: '6.5', amount: 14000 }];
  it('darajani harf farqisiz topadi', () => {
    expect(levelAmount(levels, ' b1 ')).toBe(8000);
    expect(levelAmount(levels, '6.5')).toBe(14000);
  });
  it('ro‘yxatda bo‘lmasa null', () => {
    expect(levelAmount(levels, 'C2')).toBeNull();
    expect(levelAmount([], 'B1')).toBeNull();
  });
});
