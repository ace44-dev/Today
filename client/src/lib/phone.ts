/** O'zbekiston telefon raqamlari: kiritish va ko'rsatish uchun umumiy yordamchilar. */

export const UZ_PREFIX = "+998 ";

/** Raqamdagi milliy qism (+998 siz, 9 ta raqamgacha). */
export function uzNationalDigits(value: string): string {
  let digits = value.replace(/\D/g, "");
  if ((value.trim().startsWith("+") || digits.length === 12) && digits.startsWith("998")) digits = digits.slice(3);
  else if (digits.length === 10 && digits.startsWith("0")) digits = digits.slice(1);
  // Maydon bosilganda "+998 " oldindan yoziladi: to'liq raqam joylashtirilsa prefiks ikki marta qoladi ("+998 +998 90…").
  while (digits.length > 9 && digits.startsWith("998")) digits = digits.slice(3);
  return digits;
}

/** Yozish paytida: "+998 90 123 45 67" ko'rinishiga keltiradi. Bo'sh bo'lsa "" qaytaradi. */
export function formatUzPhone(value: string): string {
  const digits = uzNationalDigits(value);
  if (!digits) return "";
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean);
  if (digits.length > 9) parts.push(digits.slice(9));
  return `+998 ${parts.join(" ")}`;
}

export function isValidUzPhone(value: string): boolean {
  return uzNationalDigits(value).length === 9;
}

/** Ro'yxat va kartalarda ko'rsatish: to'liq o'zbek raqami chiroyli, boshqasi o'zgarishsiz. */
export function displayPhone(value: string | null | undefined): string {
  if (!value) return "";
  return isValidUzPhone(value) ? formatUzPhone(value) : value;
}

/** `tel:` havolasi uchun toza raqam. */
export function telHref(value: string): string {
  return `tel:${value.replace(/[^\d+]/g, "")}`;
}
