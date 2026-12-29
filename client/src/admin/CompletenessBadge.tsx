import { LEVEL_LABEL, LEVEL_STYLE, type Completeness } from "../qabul/completeness";

/**
 * Anketa to'liqligi: yashil — to'liq, sariq — 1-2 ta yetishmaydi, qizil — ko'p yetishmaydi.
 * `muted`: o'quvchi allaqachon guruhda o'qiyapti (masalan, Excel'dan ko'chirilgan) — chala anketa xato emas, kulrang ko'rinadi.
 */
export default function CompletenessBadge({ value, muted = false }: { value?: Completeness; muted?: boolean }) {
  if (!value) return null;
  if (muted && value.level !== "complete") {
    return (
      <span title={`Yetishmaydi: ${value.missing.join(", ")}`} className="inline-flex items-center whitespace-nowrap rounded-full bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-600 ring-1 ring-inset ring-gray-200">
        {value.filled}/{value.total} maydon
      </span>
    );
  }
  const style = LEVEL_STYLE[value.level];
  const hint = value.missing.length ? `Yetishmaydi: ${value.missing.join(", ")}` : "Anketa töliq töldirilgan";
  return (
    <span
      title={hint}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${style.chip}`}
    >
      <span className={`h-2 w-2 rounded-full ${style.bar}`} aria-hidden />
      {LEVEL_LABEL[value.level]} · {value.filled}/{value.total}
    </span>
  );
}
