import { describe, expect, it } from 'vitest';
import { summarizeBooks } from './book-economics.js';

const row = (over: Record<string, unknown>) => ({
  id: 1, title: 'Kitob', active: true, buyPrice: 50_000, salePrice: 70_000, boughtQty: 0, boughtCost: 0,
  soldQty: 0, revenue: 0, collected: 0, unitCost: 50_000, stockQty: 0, soldEver: 0, ...over,
});

describe('summarizeBooks', () => {
  it('foyda = sotuv summasi − sotilganning tannarxi, foiz sotuvga nisbatan', () => {
    const { books, totals } = summarizeBooks([row({ soldQty: 10, revenue: 700_000, collected: 600_000 })], null);
    expect(books[0].cogs).toBe(500_000);
    expect(books[0].profit).toBe(200_000);
    expect(books[0].margin).toBe(28.6);
    expect(totals.profit).toBe(200_000);
    expect(totals.collected).toBe(600_000);
  });

  it('sotilmay qolgan kitob qoldig\'i tannarx va sotuv qiymati bilan ko\'rinadi', () => {
    const { books, totals } = summarizeBooks([row({ stockQty: 40, soldEver: 0 }), row({ id: 2, stockQty: 5, soldEver: 3, soldQty: 0 })], null);
    expect(books[0]).toMatchObject({ neverSold: true, idle: true, stockCost: 2_000_000, stockSale: 2_800_000 });
    expect(books[1]).toMatchObject({ neverSold: false, idle: true });
    expect(totals.idleCount).toBe(2);
    expect(totals.stockQty).toBe(45);
  });

  it('sotuv bo\'lmasa foiz null, qoldiq bo\'lmasa idle emas', () => {
    const { books, totals } = summarizeBooks([row({})], { paid: 100, owed: 50 });
    expect(books[0].margin).toBeNull();
    expect(books[0].idle).toBe(false);
    expect(totals.margin).toBeNull();
    expect(totals.supplierPaid).toBe(100);
    expect(totals.supplierOwed).toBe(50);
  });
});
