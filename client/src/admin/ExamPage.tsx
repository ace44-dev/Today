import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileCheck2, Play, RefreshCw, Search } from "lucide-react";
import { getStudents, type Student, type StudentStatus } from "../services/api";
import { panelPath } from "../services/subdomains";
import { ErrorNote, formatDate, ResultChips, STATUS_META, StatusBadge } from "./studentUi";

type Filter = "pending" | "tested" | "all";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "pending", label: "Kutayotganlar" },
  { value: "tested", label: "Natijalar" },
  { value: "all", label: "Hammasi" },
];

const matches = (status: StudentStatus, filter: Filter) =>
  filter === "all" ||
  (filter === "pending" && (status === "waiting" || status === "testing")) ||
  (filter === "tested" && (status === "tested" || status === "grouped"));

export default function ExamPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("pending");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setStudents(await getStudents());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return students
      .filter((s) => matches(s.status, filter))
      .filter((s) => !q || s.fullName.toLowerCase().includes(q) || s.phone1.replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000"));
  }, [students, filter, query]);

  const count = (value: Filter) => students.filter((s) => matches(s.status, value)).length;

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><FileCheck2 size={24} /></span>
        <div>
          <h2>Imtihon</h2>
          <p>Menejer ro‘yxatdan o‘tkazgan o‘quvchilar. Testni ochib bering, natijalar avtomatik saqlanadi.</p>
        </div>
        <button type="button" onClick={() => void load()} className="ml-auto inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
          <RefreshCw size={16} /> Yangilash
        </button>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={filter === chip.value}
              onClick={() => setFilter(chip.value)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${filter === chip.value ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}
            >
              {chip.label} <span className="opacity-70">{count(chip.value)}</span>
            </button>
          ))}
        </div>
        <label className="relative block md:w-72">
          <span className="sr-only">Ism yoki telefon bo‘yicha qidirish</span>
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ism yoki telefon" className="w-full rounded-xl border border-gray-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50" />
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <FileCheck2 className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{filter === "pending" ? "Hozircha kutayotgan o‘quvchi yo‘q" : "Hech narsa topilmadi"}</h3>
            <p className="mt-2 text-sm text-gray-500">Menejer yangi o‘quvchi qo‘shganda shu yerda paydo bo‘ladi.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-4">O‘quvchi</th>
                  <th className="px-5 py-4">Fanlar</th>
                  <th className="px-5 py-4">Natijalar</th>
                  <th className="px-5 py-4">Holati</th>
                  <th className="px-5 py-4">Amal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((student) => (
                  <tr key={student.id} className="align-top">
                    <td className="px-5 py-4">
                      <strong className="block text-gray-900">{student.fullName}</strong>
                      <span className="text-xs text-gray-500">{student.grade} · {formatDate(student.createdAt)}</span>
                    </td>
                    <td className="px-5 py-4 text-xs text-gray-700">{student.subjects.join(", ")}</td>
                    <td className="px-5 py-4"><ResultChips results={student.testResults} /></td>
                    <td className="px-5 py-4"><StatusBadge status={student.status} /></td>
                    <td className="px-5 py-4">
                      {student.status === "grouped" ? (
                        <span className="text-xs text-gray-400">{STATUS_META.grouped.label}</span>
                      ) : (
                        <Link to={panelPath(`/admin/exam/${student.id}`)} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700">
                          <Play size={14} /> {student.testResults.length ? "Testni davom ettirish" : "Testni ochish"}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
