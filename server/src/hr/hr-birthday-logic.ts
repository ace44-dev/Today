/** Tug'ilgan kun tabriklari: sof qoidalar (bazasiz). Sanalar `YYYY-MM-DD` ko'rinishida (Toshkent vaqti). */

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Bugun tug'ilgan kunimi: oy va kun bir xil; 29-fevralda tug'ilganlar kabisa bo'lmagan yilda 28-fevralda tabriklanadi. */
export function birthdayToday(birthDate: string, today: string): boolean {
  const [, bm, bd] = birthDate.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = today.slice(0, 10).split('-').map(Number);
  if (bm === 2 && bd === 29 && !isLeap(ty)) return tm === 2 && td === 28;
  return bm === tm && bd === td;
}

/** Bugun necha yoshga to'ladi. */
export const turnsOn = (birthDate: string, today: string) => Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Shablonni to'ldiradi: `{ism}` — xodim ismi, `{yosh}` — necha yoshga to'lgani. Natija Telegram HTML uchun xavfsiz (matn ham, ism ham). */
export function renderGreeting(template: string, data: { name: string; turns: number }): string {
  return escape(template).replace(/\{ism\}/g, escape(data.name)).replace(/\{yosh\}/g, String(data.turns));
}

/** HTML'siz oddiy matn (tizim bildirishnomasi va SMS uchun). */
export const plainText = (html: string) => html.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export const DEFAULT_BIRTHDAY_TEMPLATE =
  'Hurmatli {ism}! 🎉 Today Ta’lim jamoasi sizni tug‘ilgan kuningiz bilan tabriklaydi. Sizga sog‘lik, baxt va işlaringizda omad tilaymiz!';

/** E'lonlar bo'limiga tushadigan tabrik (filial xodimlari ko'radi). */
export function birthdayAnnouncement(name: string, position: string | null): { title: string; body: string } {
  const who = name.trim();
  return {
    title: `🎂 Bugun ${who}ning tug‘ilgan kuni`,
    body: `Hamkasbimiz ${who}ni${position ? ` (${position})` : ''} tug‘ilgan kuni bilan tabriklaymiz! Sog‘lik, omad va yangi yutuqlar tilaymiz.`,
  };
}
