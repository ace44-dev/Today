/** Guruhdan chiqarish sabablari. Kalit bazada saqlanadi, nom ekranda ko'rsatiladi. */
export const DEPARTURE_REASONS = {
  price: 'Narx qimmat',
  schedule: 'Vaqt mos kelmadi',
  other_center: 'Boşqa markazga ketdi',
  finished: 'Maqsadiga erişdi',
  no_interest: 'Qiziqişi yöqoldi',
  moved_group: 'Boşqa guruhga ötadi',
  to_project: 'Loyihaga ötdi (2+6, UzEdu)',
  other: 'Boşqa sabab',
} as const;

export type DepartureReason = keyof typeof DEPARTURE_REASONS;
export const DEPARTURE_REASON_KEYS = Object.keys(DEPARTURE_REASONS) as DepartureReason[];
