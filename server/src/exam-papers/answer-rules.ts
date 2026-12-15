/** Javob qoidalari (DB'siz): bir nechta to'g'ri variant ("multi") va qisqa javobdagi muqobillar. */

/** "0,2" yoki [2,0] → [0,2] (tartiblangan, takrorsiz butun sonlar). Yaroqsiz bo'lsa null. */
export function parseIndexList(value: unknown): number[] | null {
  const parts = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
  if (!parts) return null;
  const list: number[] = [];
  for (const part of parts) {
    const text = String(part).trim();
    if (text === '') continue;
    const n = Number(text);
    if (!Number.isInteger(n) || n < 0 || n > 5) return null;
    if (!list.includes(n)) list.push(n);
  }
  return list.sort((a, b) => a - b);
}

export const formatIndexList = (list: number[]) => [...list].sort((a, b) => a - b).join(',');

/** Qisqa javobning qabul qilinadigan muqobillari: `color|colour`. ("1/2" kasr bo'lgani uchun "/" ishlatilmaydi.) */
export const splitAlternatives = (answer: string): string[] => answer.split('|').map((part) => part.trim()).filter(Boolean);
