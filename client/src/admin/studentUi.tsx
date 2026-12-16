/* eslint-disable react-refresh/only-export-components -- umumiy yordamchilar va komponentlar bir faylda; faqat dev HMR'ga ta'sir qiladi */
import type { StudentStatus, StudentTestResult } from "../services/api";

type ResultLike = Pick<StudentTestResult, "subject" | "score" | "total" | "reached_level">;

/**
 * O'qish joyi yozuvi: anketada maktab faqat raqam bilan kiritiladi ("32"), shuning uchun "32-maktab" deb ko'rsatiladi.
 * Talabada universitet nomi, matnli maktab nomi esa o'zgarishsiz qoladi.
 */
export function schoolLabel(school: string | null | undefined, grade?: string | null): string {
  const value = (school ?? "").trim();
  if (!value) return "";
  if (grade === "Talaba") return value;
  return /^\d+$/.test(value) ? `${value}-maktab` : value;
}

export const STATUS_META: Record<StudentStatus, { label: string; badge: string }> = {
  waiting: { label: "Imtihon kutmoqda", badge: "bg-orange-100 text-orange-800" },
  testing: { label: "Testda", badge: "bg-blue-100 text-blue-800" },
  tested: { label: "Test topşirgan", badge: "bg-purple-100 text-purple-800" },
  grouped: { label: "Guruhda", badge: "bg-green-100 text-green-800" },
};

export const STATUS_ORDER: StudentStatus[] = ["waiting", "testing", "tested", "grouped"];

/** KK.OO.YYYY SS:DD — brauzerning o'zbekcha sana formati ("2026 M12 1") o'rniga. */
export function formatDate(value: string) {
  const d = new Date(value);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function StatusBadge({ status }: { status: StudentStatus }) {
  const meta = STATUS_META[status];
  return (
    <span className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${meta.badge}`}>
      {meta.label}
    </span>
  );
}

/** Fan bo'yicha natija va daraja chiplari. */
export function ResultChips({ results }: { results: ResultLike[] }) {
  if (!results.length) return <span className="text-xs text-gray-400">Natija yöq</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {results.map((result) => (
        <span
          key={result.subject}
          title={`${result.score} / ${result.total} töğri`}
          className="rounded-lg bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800"
        >
          {result.subject}: {result.reached_level}-daraja
          <span className="ml-1 font-normal text-green-700">({result.score}/{result.total})</span>
        </span>
      ))}
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </p>
  );
}
