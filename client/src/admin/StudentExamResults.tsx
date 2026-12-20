import { useEffect, useState } from "react";
import { FileCheck2 } from "lucide-react";
import { dateLabel, getStudentExamResults, KIND_LABELS, type StudentExamResult } from "../services/examEventsApi";

const card = "rounded-2xl border border-gray-200 bg-white";

/** O'quvchi kartasi: guruh imtihonlari (oraliq, yakuniy, mock) natijalari. Ma'lumot bo'lmasa blok ko'rinmaydi. */
export default function StudentExamResults({ studentId }: { studentId: string }) {
  const [rows, setRows] = useState<StudentExamResult[] | null>(null);

  useEffect(() => {
    let active = true;
    getStudentExamResults(studentId).then(
      (list) => { if (active) setRows(list); },
      () => { if (active) setRows([]); },
    );
    return () => { active = false; };
  }, [studentId]);

  if (!rows?.length) return null;

  return (
    <section className={`${card} p-5`}>
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-gray-900"><FileCheck2 size={16} /> Imtihon natijalari</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs font-semibold uppercase tracking-wide text-gray-500">
              <th className="py-2 pr-4">Sana</th><th className="py-2 pr-4">Imtihon</th><th className="py-2 pr-4">Natija</th><th className="py-2">Holat</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="whitespace-nowrap py-2.5 pr-4 text-gray-600">{dateLabel(row.examDate)}</td>
                <td className="py-2.5 pr-4"><strong className="font-semibold text-gray-900">{row.title}</strong><small className="block text-xs text-gray-500">{row.subject} · {KIND_LABELS[row.kind] ?? "Imtihon"}</small></td>
                <td className="whitespace-nowrap py-2.5 pr-4 font-semibold tabular-nums text-gray-900">
                  {row.status === "absent" ? "—" : row.score !== null && row.maxScore ? `${row.score} / ${row.maxScore} · ${Math.round((row.score / row.maxScore) * 100)}%` : "—"}
                </td>
                <td className="py-2.5">
                  {row.status === "absent" && <span className="text-gray-500">Kelmadi</span>}
                  {row.status === "submitted" && row.needsGrading && <span className="text-amber-700">Yozma ish baholanmagan</span>}
                  {row.ended === "kicked" && <span className="text-red-700">Imtihondan çiqarilgan</span>}
                  {row.ended === "time" && <span className="text-gray-500">Vaqt tugadi</span>}
                  {row.status === "submitted" && !row.needsGrading && !row.ended?.match(/kicked|time/) && <span className="text-green-700">Topşirdi</span>}
                  {row.violations > 0 && row.ended !== "kicked" && <span className="ml-2 text-xs text-red-700">{row.violations} ogohlantirish</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
