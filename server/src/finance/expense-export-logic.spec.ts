import { describe, expect, it } from 'vitest';

import { expenseMethodLabel, groupExpenses } from './expense-export-logic.js';

describe('groupExpenses: turlar bo‘yicha xulosa', () => {
  it('turi bo‘yicha jamlaydi, kattasidan boshlab, ulushi bilan', () => {
    const groups = groupExpenses([
      { category: 'Ijara', amount: 3_000_000 },
      { category: 'Kommunal', amount: 500_000 },
      { category: 'ijara ', amount: 1_000_000 },
      { category: '', amount: 500_000 },
    ]);
    expect(groups).toEqual([
      { category: 'Ijara', count: 2, amount: 4_000_000, percent: 80 },
      { category: 'Kommunal', count: 1, amount: 500_000, percent: 10 },
      { category: 'Turi yozilmagan', count: 1, amount: 500_000, percent: 10 },
    ]);
  });

  it('bo‘sh ro‘yxatda bo‘sh xulosa', () => {
    expect(groupExpenses([])).toEqual([]);
  });
});

describe('expenseMethodLabel', () => {
  it('naqd va karta', () => {
    expect(expenseMethodLabel('cash')).toBe('Naqd');
    expect(expenseMethodLabel('card')).toBe('Karta');
    expect(expenseMethodLabel(null)).toBe('—');
  });
});
