import { useEffect, useRef, type InputHTMLAttributes } from 'react';
import { amountToWords } from '../lib/amountWords';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max' | 'step' | 'inputMode'> & {
  value: string | number;
  /** Mavjud `e.target.value` qo'llaydigan ishlovchilar ishlayveradi: qiymat probelsiz, vergulsiz toza son. */
  onChange: (event: { target: { value: string } }) => void;
  min?: number | string;
  max?: number | string;
  /** Kasr qismi (tiyin) kerak bo'lsa. */
  decimals?: boolean;
  /** Kiritilgan summani so'z bilan inputning tagida ko'rsatadi (standart: yoqiq). Foiz kabi pul bo'lmagan maydonda `false`. */
  words?: boolean;
  /** So'z yozuvidagi birlik (standart «söm»). */
  unit?: string;
  /** So'z yozuvi bor paytda input o'ralgani uchun joylashuv sinflari (flex-1, w-40 ...) shu yerga beriladi. */
  wrapperClassName?: string;
};

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function format(raw: string, decimals: boolean): string {
  if (!raw) return '';
  const [whole, fraction] = raw.split('.');
  const head = group(whole.replace(/^0+(?=\d)/, '') || '0');
  return decimals && fraction !== undefined ? `${head}.${fraction}` : head;
}

/** Faqat raqam (va ixtiyoriy bitta nuqta) qoldiradi. */
function clean(text: string, decimals: boolean): string {
  let value = text.replace(decimals ? /[^\d.]/g : /\D/g, '');
  if (decimals) {
    const dot = value.indexOf('.');
    if (dot >= 0) value = `${value.slice(0, dot + 1)}${value.slice(dot + 1).replace(/\./g, '').slice(0, 2)}`;
  }
  return value;
}

/**
 * Pul va katta sonlar uchun maydon: yozilganda minglar vergul bilan ajratiladi (1,250,000).
 * Pastida summa so'z bilan chiqadi («bir million ikki yuz ming söm»): xato yozilganini darrov ko'rish uchun.
 * `onChange` ga toza son beriladi. `min`/`max` brauzer tekshiruvi sifatida ishlaydi (forma yuborilmaydi).
 */
export default function MoneyInput({ value, onChange, min, max, decimals = false, words = true, unit = 'söm', wrapperClassName, className, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const raw = value === null || value === undefined ? '' : String(value);
  const shown = format(raw, decimals);

  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const number = raw === '' || raw === '.' ? null : Number(raw);
    const lo = min === undefined ? null : Number(min);
    const hi = max === undefined ? null : Number(max);
    const nf = (n: number) => new Intl.NumberFormat('en-US').format(n);
    if (number !== null && lo !== null && number < lo) input.setCustomValidity(`Eng kami ${nf(lo)}`);
    else if (number !== null && hi !== null && number > hi) input.setCustomValidity(`Eng köpi ${nf(hi)}`);
    else input.setCustomValidity('');
  }, [raw, min, max]);

  function handle(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const caret = input.selectionStart ?? input.value.length;
    const digitsBefore = input.value.slice(0, caret).replace(/[^\d.]/g, '').length;
    const next = clean(input.value, decimals);
    onChange({ target: { value: next } });
    requestAnimationFrame(() => {
      const element = ref.current;
      if (!element || document.activeElement !== element) return;
      const text = format(next, decimals);
      let seen = 0;
      let position = text.length;
      for (let i = 0; i < text.length; i += 1) {
        if (/[\d.]/.test(text[i])) seen += 1;
        if (seen >= digitsBefore) { position = i + 1; break; }
      }
      if (digitsBefore === 0) position = 0;
      element.setSelectionRange(position, position);
    });
  }

  const input = <input {...rest} ref={ref} type="text" inputMode={decimals ? 'decimal' : 'numeric'} autoComplete="off" className={className} value={shown} onChange={handle} />;
  if (!words) return input;

  const spoken = amountToWords(raw, unit);
  return (
    <span className={`block min-w-0 ${wrapperClassName ?? ''}`}>
      {input}
      {/* w-0 + min-w-full: yozuv uzun bo'lsa ham input kengligini o'zgartirmaydi, faqat qatorga o'raladi. */}
      {spoken && <span className="mt-1 block w-0 min-w-full text-xs font-medium leading-snug text-emerald-700 first-letter:uppercase" aria-live="polite">{spoken}</span>}
    </span>
  );
}
