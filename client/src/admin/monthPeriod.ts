const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

/** Joriy oy: "2026-12". */
export const currentMonth = () => new Date().toLocaleDateString("sv-SE").slice(0, 7);

/** Oyni oldinga/orqaga suradi: ("2026-12", 1) → "2027-01". */
export const shiftMonth = (period: string, by: number) => {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + by, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

export const monthLabel = (period: string) => { const [year, month] = period.split("-"); return `${MONTHS[Number(month) - 1]} ${year}`; };
