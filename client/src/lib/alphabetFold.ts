/**
 * Qidiruv kaliti: eski va yangi o'zbek lotin yozuvini bir xil ko'rinishga keltiradi.
 *   Ş/ş = sh, Ç/ç = ch, Ö/ö = o, Ğ/ğ = g (o', g' dagi tutuq belgisi tashlanadi), ü = u, ı/İ = i.
 * Shuning uchun "Shuhrat" va "Şuhrat", "o'g'il" va "öğil" bir-birini topadi.
 * Ma'lumotning o'ziga tegilmaydi. Server: server/src/common/alphabet-fold.ts va bazadagi `tt_fold()` bilan bir xil qoida.
 */
const LETTERS: Record<string, string> = {
  ş: "sh", Ş: "sh", ç: "ch", Ç: "ch", ö: "o", Ö: "o", ğ: "g", Ğ: "g", ü: "u", Ü: "u", ı: "i", İ: "i",
};
const LETTERS_RE = /[şŞçÇöÖğĞüÜıİ]/g;
const APOSTROPHES_RE = /['‘’ʻʼ`´]/g;

export function foldAlphabet(text: string): string {
  return text.replace(LETTERS_RE, (c) => LETTERS[c]).replace(APOSTROPHES_RE, "").toLowerCase();
}

/** `haystack` ichida `needle` bor-yo'qligi: yozuv (eski/yangi alifbo) va katta-kichik harfga qaramay. */
export function hasText(haystack: string | null | undefined, needle: string): boolean {
  return foldAlphabet(haystack ?? "").includes(foldAlphabet(needle));
}
