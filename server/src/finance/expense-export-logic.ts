/** Xarajatlarni yuklab olish (Excel va PDF) uchun umumiy hisob. */
export interface ExpenseGroup { category: string; count: number; amount: number; percent: number }

/** Turi bo'yicha jamlash: harf katta-kichikligi va bo'sh joy farq qilmaydi, birinchi uchragan yozuv nomi olinadi. */
export function groupExpenses(rows: Array<{ category: string | null; amount: number }>): ExpenseGroup[] {
  const map = new Map<string, { category: string; count: number; amount: number }>();
  for (const row of rows) {
    const name = (row.category ?? '').trim() || 'Turi yozilmagan';
    const key = name.toLocaleLowerCase('uz');
    const cur = map.get(key) ?? { category: name, count: 0, amount: 0 };
    cur.count += 1; cur.amount += row.amount;
    map.set(key, cur);
  }
  const total = [...map.values()].reduce((s, g) => s + g.amount, 0);
  return [...map.values()]
    .map((g) => ({ ...g, percent: total > 0 ? Math.round((g.amount / total) * 1000) / 10 : 0 }))
    .sort((a, b) => b.amount - a.amount);
}

export const expenseMethodLabel = (method: string | null | undefined) => (method === 'cash' ? 'Naqd' : method === 'card' ? 'Karta' : '—');
