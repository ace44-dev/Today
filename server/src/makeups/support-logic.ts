/** Support kabinasi: xalqaro standart bo'yicha 5 o'quvchigacha individual dars. */
export const CABIN_MAX = 5;
/** Support o'quvchisi mavzu testidan shuncha va undan yuqori olsa, supportga KPI. */
export const SUPPORT_KPI_PERCENT = 90;

/** Shu soatda kabina to'lganmi (sig'im 5 dan katta yozilgan bo'lsa ham 5). */
export function cabinFull(booked: number, capacity: number): boolean {
  return booked >= Math.min(CABIN_MAX, Math.max(1, capacity));
}

/** "Boraman" deb tasdiqlab kelmagan o'quvchidan ayriladigan jeton. */
export function noShowPenalty(confirm: string | null, attended: boolean, coins: number): number {
  return confirm === 'yes' && !attended && coins > 0 ? coins : 0;
}

export function supportKpiEarned(percent: number): boolean {
  return percent >= SUPPORT_KPI_PERCENT;
}

export function validHour(hour: unknown): hour is number {
  return Number.isInteger(hour) && (hour as number) >= 0 && (hour as number) <= 23;
}
