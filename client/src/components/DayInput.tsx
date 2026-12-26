import { useEffect, useState } from "react";

/** `YYYY-MM-DD` → `kk.oo.yyyy`. */
function isoToDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : "";
}

/** Yozilgan matndan haqiqiy sana (`YYYY-MM-DD`) yoki `''` (to'liq bo'lmasa, oy 12 dan, kun oy kunlaridan oshsa). */
function dayToIso(text: string, min = "1900-01-01", max = "2100-12-31"): string {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(text);
  if (!m) return "";
  const day = Number(m[1]), month = Number(m[2]), year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > new Date(year, month, 0).getDate()) return "";
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  return iso < min || iso > max ? "" : iso;
}

/** Raqamlarni `kk.oo.yyyy` ko'rinishiga keltiradi (nuqtalar o'zi qo'yiladi). */
function mask(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join(".");
}

type Props = {
  value: string;
  onChange: (iso: string) => void;
  id?: string;
  min?: string;
  max?: string;
  required?: boolean;
  className?: string;
  "aria-label"?: string;
};

/**
 * Sana maydoni: har doim kun.oy.yil tartibida yoziladi (brauzer tiliga qarab oy va kun almashib ketmaydi).
 * Bo'sh qiymat bugungi sanaga aylanmaydi.
 */
export default function DayInput({ value, onChange, id, min, max, required, className = "", ...rest }: Props) {
  const [text, setText] = useState(() => isoToDay(value));
  useEffect(() => {
    if (dayToIso(text, min, max) !== value) setText(isoToDay(value));
    // Faqat tashqaridan kelgan qiymat o'zgarganda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const complete = text.length === 10;
  const invalid = complete && !dayToIso(text, min, max);
  return (
    <span className="relative block">
    <input
      id={id}
      inputMode="numeric"
      autoComplete="off"
      placeholder="kun.oy.yil"
      maxLength={10}
      required={required}
      value={text}
      aria-label={rest["aria-label"]}
      aria-invalid={invalid || undefined}
      title="Kun.Oy.Yil, masalan 05.03.2012"
      pattern="\d{2}\.\d{2}\.\d{4}"
      onChange={(e) => {
        const next = mask(e.target.value);
        setText(next);
        onChange(dayToIso(next, min, max));
        e.target.setCustomValidity(next.length === 10 && !dayToIso(next, min, max) ? "Sana notöğri: kun.oy.yil, masalan 05.03.2012" : "");
      }}
      className={`${className}${invalid ? " border-red-400" : ""}`}
    />
    {invalid && <span role="alert" className="absolute left-0 top-full mt-0.5 whitespace-nowrap text-[11px] font-medium text-red-600">Sana notöğri: kun.oy.yil, masalan 05.03.2012</span>}
    </span>
  );
}
