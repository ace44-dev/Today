import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { RefreshCw, Search, UserPlus, UsersRound, X } from "lucide-react";
import {
  addGroupMember,
  getGroupSuggestions,
  getStudents,
  type GroupSuggestion,
  type Student,
  type StudentStatus,
} from "../services/api";
import { getUserRole } from "../services/auth";
import { panelPath } from "../services/subdomains";
import { ErrorNote, formatDate, ResultChips, STATUS_META, STATUS_ORDER, StatusBadge } from "./studentUi";

export default function StudentsPage() {
  const role = getUserRole();
  const canManage = role === "admin" || role === "manager";

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<StudentStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [assigning, setAssigning] = useState<Student | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setStudents(await getStudents());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O‘quvchilarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { all: students.length };
    for (const s of students) result[s.status] = (result[s.status] ?? 0) + 1;
    return result;
  }, [students]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return students.filter(
      (s) =>
        (filter === "all" || s.status === filter) &&
        (!q ||
          s.fullName.toLowerCase().includes(q) ||
          (digits.length > 0 && s.phone1.replace(/\D/g, "").includes(digits))),
    );
  }, [students, filter, query]);

  const chips = [
    { value: "all" as const, label: "Hammasi" },
    ...STATUS_ORDER.map((value) => ({ value, label: STATUS_META[value].label })),
  ];

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><UserPlus size={24} /></span>
        <div>
          <h2>Qabul</h2>
          <p>Ro‘yxatdan o‘tgan o‘quvchilar, imtihon natijalari va guruhlari.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilash
          </button>
          {canManage && (
            <Link to={panelPath("/admin/students/new")} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
              <UserPlus size={16} /> Yangi o‘quvchi
            </Link>
          )}
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={filter === chip.value}
              onClick={() => setFilter(chip.value)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${filter === chip.value ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}
            >
              {chip.label} <span className="opacity-70">{counts[chip.value] ?? 0}</span>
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
          <p className="p-8 text-center text-sm text-gray-500">O‘quvchilar yuklanmoqda…</p>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <UserPlus className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{students.length === 0 ? "O‘quvchilar hozircha yo‘q" : "Hech narsa topilmadi"}</h3>
            <p className="mt-2 text-sm text-gray-500">{students.length === 0 ? "Yangi o‘quvchini ro‘yxatdan o‘tkazing." : "Filtr yoki qidiruvni o‘zgartirib ko‘ring."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-4">O‘quvchi</th>
                  <th className="px-5 py-4">Fanlar va natijalar</th>
                  <th className="px-5 py-4">Holati</th>
                  <th className="px-5 py-4">Guruh</th>
                  <th className="px-5 py-4">Ro‘yxatdan o‘tgan</th>
                  {canManage && <th className="px-5 py-4">Amal</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((student) => {
                  const untested = student.subjects.filter((s) => !student.testResults.some((r) => r.subject === s));
                  return (
                    <tr key={student.id} className="align-top">
                      <td className="px-5 py-4">
                        <strong className="block text-gray-900">{student.fullName}</strong>
                        <a className="mt-1 inline-block text-green-700 hover:underline" href={`tel:${student.phone1}`}>{student.phone1}</a>
                        <p className="mt-1 text-xs text-gray-500">{student.grade}{student.school ? ` · ${student.school}` : ""}</p>
                      </td>
                      <td className="px-5 py-4">
                        <ResultChips results={student.testResults} />
                        {untested.length > 0 && (
                          <p className="mt-2 text-xs text-gray-500">Kutilmoqda: {untested.join(", ")}</p>
                        )}
                      </td>
                      <td className="px-5 py-4"><StatusBadge status={student.status} /></td>
                      <td className="px-5 py-4 text-gray-700">
                        {student.groups.length ? student.groups.map((g) => <span key={g.id} className="block text-xs">{g.name}</span>) : <span className="text-xs text-gray-400">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-600">
                        {formatDate(student.createdAt)}
                        {student.registeredByName && <span className="block text-gray-400">{student.registeredByName}</span>}
                      </td>
                      {canManage && (
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            disabled={student.testResults.length === 0}
                            onClick={() => setAssigning(student)}
                            title={student.testResults.length === 0 ? "Avval test natijasi kerak" : undefined}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <UsersRound size={14} /> Guruhga
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {assigning && (
        <AssignGroupDialog
          student={assigning}
          onClose={() => setAssigning(null)}
          onChanged={() => void load()}
        />
      )}
    </div>
  );
}

function AssignGroupDialog({ student, onClose, onChanged }: { student: Student; onClose: () => void; onChanged: () => void }) {
  const [suggestions, setSuggestions] = useState<GroupSuggestion[] | null>(null);
  const [error, setError] = useState("");
  const [busyGroup, setBusyGroup] = useState<number | null>(null);
  const [added, setAdded] = useState<number[]>([]);

  const reload = useCallback(async () => {
    try {
      setSuggestions(await getGroupSuggestions(student.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Guruhlarni yuklab bo‘lmadi.");
    }
  }, [student.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function add(groupId: number) {
    setBusyGroup(groupId);
    setError("");
    try {
      await addGroupMember(groupId, student.id);
      setAdded((ids) => [...ids, groupId]);
      onChanged();
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Guruhga qo‘shib bo‘lmadi.");
    } finally {
      setBusyGroup(null);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Guruhga biriktirish" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{student.fullName}</h3>
            <p className="text-sm text-gray-500">Daraja natijasiga mos guruhlar</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
        </div>

        <ErrorNote message={error} />

        {!suggestions ? (
          <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : (
          <div className="space-y-5">
            {suggestions.map((item) => (
              <section key={item.subject}>
                <h4 className="mb-2 text-sm font-bold text-gray-900">
                  {item.subject} <span className="font-normal text-gray-500">· {item.level}-daraja</span>
                </h4>
                {item.groups.length === 0 ? (
                  <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-500">
                    Bu daraja uchun bo‘sh joyli guruh yo‘q. “Guruhlar” bo‘limida yangi guruh oching.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {item.groups.map((group) => (
                      <li key={group.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3">
                        <div>
                          <strong className="block text-sm text-gray-900">{group.name}</strong>
                          <small className="text-gray-500">{group.memberCount} / {group.capacity} o‘quvchi</small>
                        </div>
                        <button
                          type="button"
                          disabled={busyGroup === group.id || added.includes(group.id)}
                          onClick={() => void add(group.id)}
                          className="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          {added.includes(group.id) ? "Qo‘shildi" : "Qo‘shish"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
