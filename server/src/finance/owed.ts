/**
 * O'quvchining guruh bo'yicha qarzi (kutilgan to'lov) SQL qismlari: `group_members m` va `groups g` jadvallari bilan ishlatiladi.
 * Oylik narx: suhbatda kelishilgan (chegirmali) narx bo'lsa shu, bo'lmasa guruh narxi.
 * Birinchi oy: moliyachi suhbatda kiritgan summa (bo'lmasa to'liq oylik), ikkinchi oydan to'liq narx.
 * Hamma hisobot, o'quvchi profili va o'quvchi paneli shu qismlardan foydalanadi, shunda raqamlar bir-biridan farq qilmaydi.
 */
export const MEMBER_FEE = 'COALESCE(m.monthly_fee_override, g.monthly_fee)';

/** Guruhga qo'shilgan oydan hozirgi oygacha hisoblangan oylar soni (qo'shilgan oy ham kiradi). */
export const MEMBER_MONTHS = `GREATEST(
  (extract(year FROM current_date)::int * 12 + extract(month FROM current_date)::int)
  - (extract(year FROM m.joined_at)::int * 12 + extract(month FROM m.joined_at)::int) + 1, 0)`;

/** Shu a'zo bo'yicha hozirgacha to'lanishi kerak summa. */
export const MEMBER_EXPECTED = `(CASE WHEN ${MEMBER_MONTHS} = 0 THEN 0
  WHEN m.first_month_fee IS NOT NULL THEN m.first_month_fee + ${MEMBER_FEE} * (${MEMBER_MONTHS} - 1)
  ELSE ${MEMBER_FEE} * ${MEMBER_MONTHS} END)`;
