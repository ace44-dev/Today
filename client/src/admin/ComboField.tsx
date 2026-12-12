import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

/** Qidirishda apostrof va registr hisobga olinmaydi: «bogot» ham «Bog‘ot» ni topadi. */
const fold = (value: string) => value.toLowerCase().replace(/[‘’ʻʼ`'´]/g, "");
const MAX_SHOWN = 60;

type Props = {
  value: string;
  /** `fromList` — qiymat ro'yxatdan tanlandi (qo'lda yozilmadi). */
  onChange: (value: string, fromList: boolean) => void;
  options: string[];
  placeholder?: string;
  disabled?: boolean;
  /** Maydonning ko'rinishi (balandlik, ramka, rang). */
  className: string;
  autoComplete?: string;
  /** Kichik eslatma: ro'yxat yopiq bo'lganda ko'rsatiladi. */
  hint?: string;
};

/**
 * Qidiriladigan ro'yxat: yozgan sari variantlar chiqadi, strelka va Enter bilan tanlanadi.
 * Ro'yxatda bo'lmagan qiymatni ham qo'lda yozish mumkin. Variantlar bo'lmasa — oddiy matn maydoni.
 */
export default function ComboField({ value, onChange, options, placeholder, disabled, className, autoComplete = "off", hint }: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLUListElement>(null);
  const hasOptions = options.length > 0;

  const { shown, extra } = useMemo(() => {
    // Qiymat ro'yxatdagi variantga teng bo'lsa — to'liq ro'yxat ko'rsatiladi (ko'rib chiqish uchun).
    const term = options.includes(value) ? "" : fold(value.trim());
    const found = term ? options.filter(option => fold(option).includes(term)) : options;
    const sorted = term ? [...found].sort((a, b) => Number(!fold(a).startsWith(term)) - Number(!fold(b).startsWith(term))) : found;
    return { shown: sorted.slice(0, MAX_SHOWN), extra: Math.max(0, sorted.length - MAX_SHOWN) };
  }, [options, value]);

  useEffect(() => { setActive(-1); }, [shown]);
  useEffect(() => {
    if (active >= 0) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function choose(option: string) {
    onChange(option, true);
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!hasOptions) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) { setOpen(true); return; }
      setActive(index => Math.min(shown.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(index => Math.max(0, index - 1));
    } else if (event.key === "Enter" && open && active >= 0 && shown[active]) {
      event.preventDefault();
      choose(shown[active]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div className="relative">
      <input
        role="combobox"
        aria-expanded={open && hasOptions}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        value={value}
        disabled={disabled}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={`${className} ${hasOptions ? "pr-9" : ""} disabled:cursor-not-allowed disabled:!border-gray-200 disabled:!bg-gray-50 disabled:text-gray-400`}
        onChange={event => { onChange(event.target.value, false); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {hasOptions && <ChevronDown size={16} aria-hidden className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 ${disabled ? "opacity-50" : ""}`} />}
      {open && hasOptions && !disabled && (
        <ul
          id={listId}
          role="listbox"
          ref={listRef}
          // Menejer paneli `bg-white` ni shaffof qiladi, shuning uchun qat'iy rang beriladi.
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-gray-200 bg-[#ffffff] p-1 shadow-xl"
        >
          {shown.length === 0 && <li role="presentation" className="px-3 py-2 text-sm text-gray-500">Ro‘yxatda topilmadi, yozganingiz saqlanadi.</li>}
          {shown.map((option, index) => (
            <li
              key={option}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={option === value}
              // Fokus maydonda qolishi uchun blur'dan oldin tanlanadi.
              onMouseDown={event => { event.preventDefault(); choose(option); }}
              onMouseEnter={() => setActive(index)}
              className={`cursor-pointer rounded-lg px-3 py-2 text-sm ${index === active ? "bg-green-50 text-green-900" : "text-gray-800"} ${option === value ? "font-semibold" : ""}`}
            >
              {option}
            </li>
          ))}
          {extra > 0 && <li role="presentation" className="px-3 py-2 text-xs text-gray-500">Yana {extra} ta bor, qidiruvni aniqlashtiring.</li>}
        </ul>
      )}
      {hint && !open && <small className="mt-1 block text-xs text-gray-500">{hint}</small>}
    </div>
  );
}
