/** Guruh sig'imi faqat shu to'rt toifadan biri (5-6 o'quvchi bilan guruh ochilmasin). */
export const GROUP_CAPACITIES = [16, 18, 20, 24] as const;
export const DEFAULT_GROUP_CAPACITY = 16;
export const CAPACITY_ERROR = `Guruh siğimi faqat ${GROUP_CAPACITIES.join(', ')} böladi.`;

export const isGroupCapacity = (n: number) => (GROUP_CAPACITIES as readonly number[]).includes(n);

/**
 * Yangi guruh: sig'im ro'yxatda bo'lishi shart. Mavjud guruh: o'zgartirilmasa eskisi qoladi
 * (import qilingan katta guruhlar buzilmasin), o'zgartirilsa ro'yxatdan bo'ladi.
 */
export function capacityError(next: number, current?: { capacity: number }): string | null {
  if (current && next === current.capacity) return null;
  return isGroupCapacity(next) ? null : CAPACITY_ERROR;
}
