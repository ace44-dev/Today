/** Guruhdan chiqarish sabablari. Kalit bazada saqlanadi, nom ekranda ko'rsatiladi. */
export const DEPARTURE_REASONS = {
  price: 'Narx qimmat',
  schedule: 'Vaqt mos kelmadi',
  other_center: 'Boshqa markazga ketdi',
  finished: 'Maqsadiga erishdi',
  no_interest: 'Qiziqishi yo‘qoldi',
  moved_group: 'Boshqa guruhga o‘tadi',
  other: 'Boshqa sabab',
} as const;

export type DepartureReason = keyof typeof DEPARTURE_REASONS;
export const DEPARTURE_REASON_KEYS = Object.keys(DEPARTURE_REASONS) as DepartureReason[];
