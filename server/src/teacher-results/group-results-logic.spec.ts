import { describe, expect, it } from 'vitest';
import { daysLeft, meetsMinimum } from './group-results-logic.js';

describe('meetsMinimum', () => {
  it('istalgan natija yetadi, agar minimal tur berilmagan bo‘lsa', () => {
    expect(meetsMinimum({ minType: null, minLevel: null }, { typeId: 'ielts', score: '4.0' })).toBe(true);
  });
  it('CEFR darajasini tartib bo‘yicha solishtiradi', () => {
    const rule = { minType: 'cefr', minLevel: 'B1' };
    expect(meetsMinimum(rule, { typeId: 'cefr', score: 'B2' })).toBe(true);
    expect(meetsMinimum(rule, { typeId: 'cefr', score: 'b1' })).toBe(true);
    expect(meetsMinimum(rule, { typeId: 'cefr', score: 'A2' })).toBe(false);
  });
  it('boshqa tur yetmaydi', () => {
    expect(meetsMinimum({ minType: 'cefr', minLevel: 'B1' }, { typeId: 'ielts', score: '7.0' })).toBe(false);
  });
  it('KPI darajalari tartibi va son bo‘yicha', () => {
    const order = ['5.5', '6.0', '6.5', '7.0'];
    expect(meetsMinimum({ minType: 'ielts', minLevel: '6.0' }, { typeId: 'ielts', score: '6.5' }, order)).toBe(true);
    expect(meetsMinimum({ minType: 'ielts', minLevel: '6.0' }, { typeId: 'ielts', score: '5.5' }, order)).toBe(false);
    expect(meetsMinimum({ minType: 'milliy', minLevel: '70' }, { typeId: 'milliy', score: '71,5' })).toBe(true);
  });
});

describe('daysLeft', () => {
  it('kunlarni hisoblaydi', () => {
    expect(daysLeft('2026-12-31', '2026-12-24')).toBe(7);
    expect(daysLeft('2026-12-24', '2026-12-24')).toBe(0);
    expect(daysLeft('2026-12-20', '2026-12-24')).toBe(-4);
  });
});
