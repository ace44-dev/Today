/**
 * O'quvchiga mos guruhni tanlash: avval o'z darajasidagi guruhlar (o'tilgan mavzusi kamrog'i tepada),
 * mos guruh bo'lmasa yoki hammasi ancha o'tib ketgan bo'lsa yaqin darajalar. Rejaning katta qismi o'tilgan guruhga
 * qo'shishda ogohlantirish chiqadi (taqiqlanmaydi).
 */
export type GroupCandidate = {
  id: number; name: string; subject: string; level: number; capacity: number; memberCount: number;
  /** Kutilayotgan guruh: hali ochilmagan, o'quvchi yig'ilmoqda. */
  pending?: boolean;
  /** Guruh o'tgan eng oxirgi mavzu tartibi (kurs rejasida), reja yoki bog'lanish bo'lmasa null. */
  unitsDone: number | null;
  /** Kurs rejasidagi jami mavzular (tasdiqlangan reja bo'lmasa 0). */
  unitsTotal: number;
};

export type RankedGroup = GroupCandidate & { progress: number | null; levelDiff: number; nearest: boolean; warning: string | null };

/** Reja shu ulushdan ko'p o'tilgan bo'lsa, kech qo'shilish ogohlantirishi chiqadi. */
export const LATE_JOIN_RATIO = 0.3;
const MAX_LEVEL_DIFF = 1;

export function rankGroups(candidates: GroupCandidate[], studentLevel: number): RankedGroup[] {
  const ranked = candidates
    .filter((group) => group.memberCount < group.capacity && Math.abs(group.level - studentLevel) <= MAX_LEVEL_DIFF)
    .map<RankedGroup>((group) => {
      const progress = group.unitsTotal > 0 && group.unitsDone !== null ? Math.min(group.unitsDone / group.unitsTotal, 1) : null;
      const levelDiff = Math.abs(group.level - studentLevel);
      const late = progress !== null && progress >= LATE_JOIN_RATIO;
      return {
        ...group, progress, levelDiff, nearest: levelDiff > 0,
        warning: late ? `Guruh rejaning ${Math.round((progress ?? 0) * 100)}% qismini ötgan (${group.unitsDone}/${group.unitsTotal} mavzu): öquvçi yetib olişi qiyin bölişi mumkin.` : null,
      };
    });
  const byFit = (a: RankedGroup, b: RankedGroup) => a.levelDiff - b.levelDiff || (a.progress ?? 0) - (b.progress ?? 0) || a.name.localeCompare(b.name);
  const exact = ranked.filter((group) => !group.nearest).sort(byFit);
  const comfortableExact = exact.some((group) => !group.warning);
  if (comfortableExact) return exact;
  return [...exact, ...ranked.filter((group) => group.nearest).sort(byFit)];
}
