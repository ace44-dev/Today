/**
 * O'quvchining guruh bo'yicha qarzi (kutilgan to'lov) SQL qismlari: `group_members m` va `groups g` jadvallari bilan ishlatiladi.
 * Oylik narx: suhbatda kelishilgan (chegirmali) narx bo'lsa shu, bo'lmasa guruh narxi.
 * Birinchi oy: moliyachi suhbatda kiritgan summa (bo'lmasa to'liq oylik), ikkinchi oydan to'liq narx.
 * Hamma hisobot, o'quvchi profili va o'quvchi paneli shu qismlardan foydalanadi, shunda raqamlar bir-biridan farq qilmaydi.
 */
export const MEMBER_FEE = 'COALESCE(m.monthly_fee_override, g.monthly_fee)';

const monthIndex = (d: string) => `(extract(year FROM ${d})::int * 12 + extract(month FROM ${d})::int)`;

/**
 * Guruhga qo'shilgan oydan hozirgi oygacha hisoblangan oylar soni (qo'shilgan oy ham kiradi).
 * O'quvchi 2+6 ga o'tgan bo'lsa (`m.project_from`): o'tgan oyigacha (shu oy ham, u allaqachon to'langan) oddiy kurs,
 * keyingi oylarni loyiha hisoblaydi. Guruhga qo'shilgan kunining o'zidan 2+6 da bo'lsa, oddiy kurs oyi yo'q. Loyihadan chiqib oddiy kursga qaytgan bo'lsa (`m.project_to`), qaytgan oydan yana hisoblanadi.
 */
export const MEMBER_MONTHS = `CASE WHEN m.project_from <= (m.joined_at AT TIME ZONE 'Asia/Tashkent')::date THEN 0 ELSE GREATEST(
  ${monthIndex('LEAST(current_date, COALESCE(m.project_from, current_date))')} - ${monthIndex('m.joined_at')} + 1, 0) END
  + CASE WHEN m.project_from IS NOT NULL AND m.project_to IS NOT NULL
         THEN GREATEST(${monthIndex('current_date')} - ${monthIndex('m.project_to')} + 1, 0) ELSE 0 END`;

/** Shu a'zo bo'yicha hozirgacha to'lanishi kerak summa. */
export const MEMBER_EXPECTED = `(CASE WHEN ${MEMBER_MONTHS} = 0 THEN 0
  WHEN m.first_month_fee IS NOT NULL THEN m.first_month_fee + ${MEMBER_FEE} * (${MEMBER_MONTHS} - 1)
  ELSE ${MEMBER_FEE} * ${MEMBER_MONTHS} END)`;
