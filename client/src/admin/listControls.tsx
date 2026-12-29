import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { PAGE_SIZES } from "./usePagedList";

export function SearchBox({
  value,
  onChange,
  placeholder = "Qidiriş",
  label,
  className = "md:w-72",
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">{label ?? placeholder}</span>
      <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="h-10 w-full rounded-[10px] border border-gray-200 bg-white pl-10 pr-9 text-sm text-gray-900 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-500/20 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Qidiruvni tozalaş"
          onClick={() => onChange("")}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        >
          <X size={15} />
        </button>
      )}
    </label>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  allLabel = "Hammasi",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  allLabel?: string;
}) {
  return (
    <label className="block">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="h-10 w-full rounded-[10px] border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-500/20"
      >
        <option value="">{label}: {allLabel.toLowerCase()}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

/** Ko'rsatiladigan sahifa raqamlari: 1 … 4 5 [6] 7 8 … 20 */
function pageWindow(page: number, last: number): Array<number | "gap-left" | "gap-right"> {
  if (last <= 7) return Array.from({ length: last }, (_, index) => index + 1);
  const pages = new Set([1, last, page - 1, page, page + 1]);
  const sorted = [...pages].filter((value) => value >= 1 && value <= last).sort((a, b) => a - b);
  const result: Array<number | "gap-left" | "gap-right"> = [];
  sorted.forEach((value, index) => {
    const previous = sorted[index - 1];
    if (previous !== undefined && value - previous > 1) result.push(index < sorted.length / 2 ? "gap-left" : "gap-right");
    result.push(value);
  });
  return result;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  onPageSize,
  disabled = false,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  onPageSize?: (size: number) => void;
  disabled?: boolean;
}) {
  if (total === 0) return null;
  const last = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const button =
    "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <nav aria-label="Sahifalaş" className="flex flex-col items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-600 sm:flex-row">
      <div className="flex items-center gap-3">
        <span>
          <strong className="text-gray-900">{from}–{to}</strong> / {total}
        </span>
        {onPageSize && (
          <label className="flex items-center gap-2">
            <span className="sr-only">Sahifadagi qatorlar soni</span>
            <select
              value={pageSize}
              disabled={disabled}
              onChange={(event) => onPageSize(Number(event.target.value))}
              className="h-9 rounded-lg border border-gray-200 bg-white px-2 text-sm outline-none focus:border-green-500"
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>{size} ta</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {last > 1 && (
        <div className="flex items-center gap-1.5">
          <button type="button" className={`${button} border-gray-200 bg-white text-gray-700 hover:bg-green-50`} disabled={disabled || page <= 1} onClick={() => onPage(page - 1)} aria-label="Oldingi sahifa">
            <ChevronLeft size={16} />
          </button>
          {pageWindow(page, last).map((entry) =>
            typeof entry === "string" ? (
              <span key={entry} className="px-1 text-gray-400">…</span>
            ) : (
              <button
                key={entry}
                type="button"
                disabled={disabled}
                aria-current={entry === page ? "page" : undefined}
                onClick={() => onPage(entry)}
                className={`${button} ${entry === page ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}
              >
                {entry}
              </button>
            ),
          )}
          <button type="button" className={`${button} border-gray-200 bg-white text-gray-700 hover:bg-green-50`} disabled={disabled || page >= last} onClick={() => onPage(page + 1)} aria-label="Keyingi sahifa">
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </nav>
  );
}
