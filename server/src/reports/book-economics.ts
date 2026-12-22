/** Kitob iqtisodi hisobi (sof funksiyalar): foyda, foiz va qoldiq. */
export type BookRow = {
  id: number;
  title: string;
  active: boolean;
  buyPrice: number;
  salePrice: number;
  boughtQty: number;
  boughtCost: number;
  soldQty: number;
  revenue: number;
  collected: number;
  unitCost: number;
  stockQty: number;
  soldEver: number;
};

export type BookEconomics = ReturnType<typeof summarizeBooks>;

const round = (value: number) => Math.round(value);
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : null);

/** Kitob qatorlaridan foyda, foiz va qoldiq hisobi. Tannarx — nashriyotdan o'rtacha olingan narx (kelgan kitoblar bo'yicha). */
export function summarizeBooks(rows: BookRow[], supplier: { paid: number; owed: number } | null) {
  const books = rows.map((row) => {
    const cogs = round(row.soldQty * row.unitCost);
    const profit = round(row.revenue - cogs);
    return {
      id: row.id,
      title: row.title,
      active: row.active,
      buyPrice: row.buyPrice,
      salePrice: row.salePrice,
      boughtQty: row.boughtQty,
      boughtCost: round(row.boughtCost),
      soldQty: row.soldQty,
      revenue: round(row.revenue),
      collected: round(row.collected),
      cogs,
      profit,
      margin: pct(profit, row.revenue),
      stockQty: row.stockQty,
      stockCost: round(row.stockQty * row.unitCost),
      stockSale: round(row.stockQty * row.salePrice),
      /** Qoldiq bor, lekin hech qachon sotilmagan. */
      neverSold: row.stockQty > 0 && row.soldEver === 0,
      /** Qoldiq bor, lekin tanlangan davrda sotilmagan. */
      idle: row.stockQty > 0 && row.soldQty === 0,
    };
  });
  const sum = (pick: (book: (typeof books)[number]) => number) => books.reduce((total, book) => total + pick(book), 0);
  const revenue = sum((book) => book.revenue);
  const cogs = sum((book) => book.cogs);
  const profit = revenue - cogs;
  return {
    totals: {
      boughtQty: sum((book) => book.boughtQty),
      boughtCost: sum((book) => book.boughtCost),
      soldQty: sum((book) => book.soldQty),
      revenue,
      collected: sum((book) => book.collected),
      cogs,
      profit,
      margin: pct(profit, revenue),
      stockQty: sum((book) => book.stockQty),
      stockCost: sum((book) => book.stockCost),
      stockSale: sum((book) => book.stockSale),
      idleCount: books.filter((book) => book.idle).length,
      supplierPaid: supplier ? round(supplier.paid) : null,
      supplierOwed: supplier ? round(supplier.owed) : null,
    },
    books,
  };
}
