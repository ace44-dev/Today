import { useId, useState } from "react";
import { checkBirth, splitBirth, type BirthParts } from "../lib/birthDate";

/**
 * Tug'ilgan kun: uchta alohida maydon, har birining ustida "Kun", "Oy", "Yil" yozuvi.
 * Kun va oy adashtirilmasligi uchun oy 12 dan, kun oydagi kunlardan oshmaydi. To'liq va to'g'ri bo'lsa ISO sana beradi.
 */
export default function BirthDateInput({ value, onChange, inputClassName, labelClassName = "mb-1 block text-[11px] font-bold text-gray-500", required }: {
  value: string; onChange: (iso: string) => void; inputClassName: string; labelClassName?: string; required?: boolean;
}) {
  const id = useId();
  const [parts, setParts] = useState<BirthParts>(() => splitBirth(value));
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    if (value === "" || value !== checkBirth(parts).iso) setParts(splitBirth(value));
  }
  const { error } = checkBirth(parts);
  const set = (key: keyof BirthParts, max: number) => (e: { target: { value: string } }) => {
    const next = { ...parts, [key]: e.target.value.replace(/\D/g, "").slice(0, max) };
    setParts(next);
    const iso = checkBirth(next).iso;
    setPrev(iso);
    onChange(iso);
  };
  return (
    <div>
      <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-2">
        <label htmlFor={`${id}-d`}><span className={labelClassName}>Kun</span>
          <input id={`${id}-d`} inputMode="numeric" required={required} placeholder="25" value={parts.day} onChange={set("day", 2)} className={inputClassName} aria-invalid={Boolean(error)} />
        </label>
        <label htmlFor={`${id}-m`}><span className={labelClassName}>Oy</span>
          <input id={`${id}-m`} inputMode="numeric" required={required} placeholder="5" value={parts.month} onChange={set("month", 2)} className={inputClassName} aria-invalid={Boolean(error)} />
        </label>
        <label htmlFor={`${id}-y`}><span className={labelClassName}>Yil</span>
          <input id={`${id}-y`} inputMode="numeric" required={required} placeholder="2014" value={parts.year} onChange={set("year", 4)} className={inputClassName} aria-invalid={Boolean(error)} />
        </label>
      </div>
      {error && <p className="mt-1 text-xs font-semibold text-red-600" role="alert">{error}</p>}
    </div>
  );
}
