/** Tanlangan filial xotirasi (importsiz, `adminApi` ham, filial sahifalari ham ishlata oladi). */
const ACTIVE_KEY = 'today_filial';

/** Tanlangan filial: `all` yoki filial id (matn). Tanlanmagan bo'lsa `null` — sarlavha yuborilmaydi. */
export function getActiveFilial(): string | null {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setActiveFilial(value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(ACTIVE_KEY);
    else localStorage.setItem(ACTIVE_KEY, value);
  } catch {
    // Brauzer xotirasi yopiq bo'lsa tanlov saqlanmaydi, lekin ilova ishlayveradi.
  }
}
