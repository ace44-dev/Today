// Summani so'z bilan yozadi (o'zbekcha), loyiha imlosida: ö = o‘, ş = sh, ç = ch.
// Masalan: "1250000" → "bir million ikki yuz ellik ming söm".

const ONES = ['', 'bir', 'ikki', 'uç', 'tört', 'beş', 'olti', 'yetti', 'sakkiz', 'töqqiz'];
const TENS = ['', 'ön', 'yigirma', 'öttiz', 'qirq', 'ellik', 'oltmiş', 'yetmiş', 'sakson', 'töqson'];
const SCALES = ['', 'ming', 'million', 'milliard', 'trillion'];

/** 1..999 ni so'zga aylantiradi. */
function triple(n: number): string {
  const hundreds = Math.floor(n / 100);
  const tens = Math.floor((n % 100) / 10);
  const ones = n % 10;
  return [hundreds ? `${ONES[hundreds]} yuz` : '', TENS[tens], ONES[ones]].filter(Boolean).join(' ');
}

/** Butun son (faqat raqamlar, matn ko'rinishida) → so'z. Juda katta bo'lsa null. */
export function wholeToWords(digits: string): string | null {
  const text = digits.replace(/^0+(?=\d)/, '');
  if (!/^\d+$/.test(text)) return null;
  if (text === '0') return 'nol';
  if (text.length > SCALES.length * 3) return null;
  const parts: string[] = [];
  for (let end = text.length, scale = 0; end > 0; end -= 3, scale += 1) {
    const chunk = Number(text.slice(Math.max(0, end - 3), end));
    if (chunk) parts.unshift([triple(chunk), SCALES[scale]].filter(Boolean).join(' '));
  }
  return parts.join(' ');
}

/**
 * `MoneyInput` qiymati ("1250000" yoki "1250000.5") → "bir million ikki yuz ellik ming söm".
 * Bo'sh yoki o'qib bo'lmaydigan qiymatda null (hech narsa ko'rsatilmaydi).
 */
export function amountToWords(raw: string | number | null | undefined, unit = 'söm'): string | null {
  const text = raw === null || raw === undefined ? '' : String(raw).trim();
  if (!text || text === '.') return null;
  const [whole, fraction = ''] = text.split('.');
  const head = wholeToWords(whole || '0');
  if (head === null) return null;
  const tiyin = Number(fraction.padEnd(2, '0').slice(0, 2));
  return `${head} ${unit}${tiyin > 0 ? ` ${wholeToWords(String(tiyin))} tiyin` : ''}`;
}
