import { LEVEL_LABEL, LEVEL_STYLE, type Completeness } from "../qabul/completeness";

/** Anketa to'liqligi: yashil — to'liq, sariq — 1-2 ta yetishmaydi, qizil — ko'p yetishmaydi. */
export default function CompletenessBadge({ value }: { value?: Completeness }) {
  if (!value) return null;
  const style = LEVEL_STYLE[value.level];
  const hint = value.missing.length ? `Yetishmaydi: ${value.missing.join(", ")}` : "Anketa to‘liq to‘ldirilgan";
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
