import { useRef, type InputHTMLAttributes } from "react";
import { UZ_PREFIX, formatUzPhone } from "../lib/phone";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string;
  onChange: (value: string) => void;
};

/**
 * Telefon maydoni: bosilganda "+998 " oldindan yoziladi, yozilganda
 * "+998 90 123 45 67" ko'rinishiga keladi. Faqat "+998 " qolsa, maydon bo'shatiladi.
 */
export default function PhoneInput({ value, onChange, onFocus, onBlur, placeholder, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <input
      {...rest}
      ref={ref}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      value={value}
      placeholder={placeholder ?? "+998 90 123 45 67"}
      onFocus={event => {
        if (!value) {
          onChange(UZ_PREFIX);
          const el = event.currentTarget;
          requestAnimationFrame(() => { if (el.value === UZ_PREFIX) el.setSelectionRange(UZ_PREFIX.length, UZ_PREFIX.length); });
        }
        onFocus?.(event);
      }}
      onChange={event => onChange(formatUzPhone(event.target.value) || (event.target.value ? UZ_PREFIX : ""))}
      onBlur={event => {
        if (value.trim() === UZ_PREFIX.trim()) onChange("");
        onBlur?.(event);
      }}
    />
  );
}
