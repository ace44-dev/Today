/**
 * Qidiruv kaliti: eski va yangi o'zbek lotin yozuvini bir xil ko'rinishga keltiradi.
 *   Ş/ş = sh, Ç/ç = ch, Ö/ö = o, Ğ/ğ = g (o', g' dagi tutuq belgisi tashlanadi), ü = u, ı/İ = i.
 * Shuning uchun "Shuhrat", "Şuhrat", "o'g'il", "öğil" hammasi bir xil kalit beradi.
 * Ma'lumotning o'ziga tegilmaydi: faqat qidiruv va solishtirish uchun.
 * Bazadagi `tt_fold(text)` funksiyasi (migratsiya 1815450000000) aynan shu qoida bilan ishlaydi:
 * birini o'zgartirsangiz ikkinchisini ham o'zgartiring.
 */
const LETTERS: Record<string, string> = {
  ş: 'sh', Ş: 'sh', ç: 'ch', Ç: 'ch', ö: 'o', Ö: 'o', ğ: 'g', Ğ: 'g', ü: 'u', Ü: 'u', ı: 'i', İ: 'i',
};
const LETTERS_RE = /[şŞçÇöÖğĞüÜıİ]/g;
const APOSTROPHES_RE = /['‘’ʻʼ`´]/g;

export function foldAlphabet(text: string): string {
  return text.replace(LETTERS_RE, (c) => LETTERS[c]).replace(APOSTROPHES_RE, '').toLowerCase();
}
