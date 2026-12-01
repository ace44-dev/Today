/**
 * TypeORM (postgres) UPDATE/DELETE ... RETURNING so'rovida natijani
 * `[qatorlar, soni]` ko'rinishida qaytaradi, SELECT/INSERT da esa oddiy massiv.
 * Bu yordamchi ikkala holatda ham qaytgan qatorlar massivini beradi.
 */
export function returnedRows<T = Record<string, unknown>>(result: unknown): T[] {
  if (Array.isArray(result) && Array.isArray(result[0]) && typeof result[1] === 'number') {
    return result[0] as T[];
  }
  return result as T[];
}
