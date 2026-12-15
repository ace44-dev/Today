import { displayPhone, telHref } from "../lib/phone";
import { levelName } from "../qabul/levels";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { IdCard, PencilLine, RefreshCw, UserPlus, UsersRound } from "lucide-react";
import {
  addGroupMember,
  getGroupSuggestions,
  getStudentsPage,
  getStudentStats,
  type GroupSuggestion,
  type StudentCredentials,
  type Student,
  type StudentStats,
  type StudentStatus,
} from "../services/api";
import { getUserRole } from "../services/auth";
import { panelPath } from "../services/subdomains";
import CredentialsDialog from "./CredentialsDialog";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { Badge, Dialog, primaryButton } from "./ui";
import { ErrorNote, formatDate, ResultChips, STATUS_META, STATUS_ORDER, StatusBadge } from "./studentUi";
import CompletenessBadge from "./CompletenessBadge";
import TabletsStrip from "./TabletsStrip";

const GRADE_OPTIONS = [
  ...Array.from({ length: 11 }, (_, index) => `${index + 1}-sinf`),
  "Tayyorlov sinfi",
  "Maktabni tamomlagan",
  "Talaba",
].map((value) => ({ value, label: value }));
const SUBJECT_OPTIONS = [
  "Ona tili va adabiyoti", "Fizika", "Rus tili va adabiyoti", "IELTS", "Tarix", "Biologiya",
  "Huquq", "Geografiya", "Matematika", "Kimyo", "Ingliz tili", "Turk tili",
].map((value) => ({ value, label: value }));

export default function StudentsPage() {
  const role = getUserRole();
  const canManage = role === "superadmin" || role === "manager";

  const [stats, setStats] = useState<StudentStats | null>(null);
  const [filter, setFilter] = useState<StudentStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [grade, setGrade] = useState("");
  const [subject, setSubject] = useState("");
  const [psych, setPsych] = useState("");
  const [assigning, setAssigning] = useState<Student | null>(null);
  const search = useDebounced(query.trim());

  const list = usePagedList<Student>(
    (page, pageSize) =>
      getStudentsPage({ page, pageSize, q: search, status: filter === "all" ? "" : filter, grade, subject, psych }),
    [search, filter, grade, subject, psych],
  );
  const { items: students, loading, error, total } = list;

  const loadStats = useCallback(async () => {
    try {
      setStats(await getStudentStats());
    } catch {
      /* hisoblagichlar ixtiyoriy */
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const refreshAll = () => {
    list.reload();
    void loadStats();
  };
  const counts: Record<string, number> = { all: stats?.total ?? 0, ...(stats ?? {}) };
  const hasFilters = Boolean(search || filter !== "all" || grade || subject || psych);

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
          <button type="button" onClick={refreshAll} className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50">
            <RefreshCw size={16} /> Yangilash
          </button>
          {canManage && (
            <Link to={panelPath("/admin/students/new")} className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700">
              <UserPlus size={16} /> Yangi o‘quvchi
            </Link>
          )}
        </div>
      </div>

      <ErrorNote message={error} />

      {canManage && <TabletsStrip />}

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={filter === chip.value}
              onClick={() => setFilter(chip.value)}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${filter === chip.value ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-700 hover:border-green-500 hover:bg-green-50"}`}
            >
              {chip.label}
              <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${filter === chip.value ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"}`}>{counts[chip.value] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchBox value={query} onChange={setQuery} placeholder="Ism yoki telefon" label="Ism yoki telefon bo‘yicha qidirish" className="min-w-60 flex-1 md:max-w-md" />
          <FilterSelect label="Sinf" value={grade} onChange={setGrade} options={GRADE_OPTIONS} />
          <FilterSelect label="Fan" value={subject} onChange={setSubject} options={SUBJECT_OPTIONS} />
          <FilterSelect label="So‘rovnoma" value={psych} onChange={setPsych} allLabel="So‘rovnoma: hammasi" options={[{ value: "flagged", label: "E’tibor talab qiladi" }, { value: "done", label: "Topshirgan" }, { value: "missing", label: "Topshirmagan" }]} />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && students.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">O‘quvchilar yuklanmoqda…</p>
        ) : students.length === 0 ? (
          <div className="p-10 text-center">
            <UserPlus className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{!hasFilters ? "O‘quvchilar hozircha yo‘q" : "Hech narsa topilmadi"}</h3>
            <p className="mt-2 text-sm text-gray-500">{!hasFilters ? "Yangi o‘quvchini ro‘yxatdan o‘tkazing." : "Filtr yoki qidiruvni o‘zgartirib ko‘ring."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-4">O‘quvchi</th>
                  <th className="px-5 py-4">Anketa</th>
                  <th className="px-5 py-4">Fanlar va natijalar</th>
                  <th className="px-5 py-4">Holati</th>
                  <th className="px-5 py-4">Guruh</th>
                  <th className="whitespace-nowrap px-5 py-4">Ro‘yxatdan o‘tgan</th>
                  {canManage && <th className="px-5 py-4">Amal</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {students.map((student) => {
                  const untested = student.subjects.filter((s) => !student.testResults.some((r) => r.subject === s));
                  return (
                    <tr key={student.id} className="align-top">
                      <td className="px-5 py-4">
                        <Link to={panelPath(`/admin/students/${student.id}`)} className="block font-bold text-gray-900 hover:text-green-700 hover:underline">{student.fullName}</Link>
                        <a className="mt-1 inline-block text-green-700 hover:underline" href={telHref(student.phone1)}>{displayPhone(student.phone1)}</a>
                        <p className="mt-1 text-xs text-gray-500">{student.grade}{student.school ? ` · ${student.school}` : ""}</p>
                        {(student.psychFlags ?? 0) > 0 && <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800" title="Psixologik so‘rovnomada e’tibor talab qiladigan javoblar">⚑ {student.psychFlags} ta diqqat</span>}
                      </td>
                      <td className="px-5 py-4"><CompletenessBadge value={student.completeness} /></td>
                      <td className="px-5 py-4">
                        <ResultChips results={student.testResults} />
                        {untested.length > 0 && (
                          <p className="mt-2 text-xs text-gray-500">Kutilmoqda: {untested.join(", ")}</p>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <StatusBadge status={student.status} />
                        {student.status === "tested" && (
                          <p className={`mt-1 text-xs font-semibold ${student.dealStatus === "agreed" ? "text-green-700" : student.dealStatus === "declined" ? "text-red-600" : "text-amber-700"}`}>
                            {student.dealStatus === "agreed" ? "Kelishildi" : student.dealStatus === "declined" ? "Rad etilgan" : "Suhbat kutmoqda"}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-4 text-gray-700">
                        {student.groups.length ? student.groups.map((g) => <span key={g.id} className="block text-xs">{g.name}</span>) : <span className="text-xs text-gray-400">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-600">
                        {formatDate(student.createdAt)}
                        {student.registeredByName && <span className="block text-gray-400">{student.registeredByName}</span>}
                      </td>
                      {canManage && (
                        <td className="flex gap-2 px-5 py-4">
                          <Link
                            to={panelPath(`/admin/students/${student.id}`)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50"
                          >
                            <IdCard size={14} /> Karta
                          </Link>
                          {student.completeness && student.completeness.level !== "complete" && (
                            <Link
                              to={panelPath(`/admin/students/${student.id}/edit`)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                              title="Anketa chala: yetishmayotgan maydonlarni to‘ldirish"
                            >
                              <PencilLine size={14} /> To‘ldirish
                            </Link>
                          )}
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
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {assigning && (
        <AssignGroupDialog
          student={assigning}
          onClose={() => setAssigning(null)}
          onChanged={refreshAll}
        />
      )}
    </div>
  );
}

export function AssignGroupDialog({ student, onClose, onChanged }: { student: Student; onClose: () => void; onChanged: () => void }) {
  const [suggestions, setSuggestions] = useState<GroupSuggestion[] | null>(null);
  const [error, setError] = useState("");
  const [busyGroup, setBusyGroup] = useState<number | null>(null);
  const [added, setAdded] = useState<number[]>([]);
  const [credentials, setCredentials] = useState<StudentCredentials | null>(null);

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
      const result = await addGroupMember(groupId, student.id);
      if (result.credentials) setCredentials(result.credentials);
      setAdded((ids) => [...ids, groupId]);
      onChanged();
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Guruhga qo‘shib bo‘lmadi.");
    } finally {
      setBusyGroup(null);
    }
  }

  if (credentials) return <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />;

  return (
    <Dialog title={student.fullName} description="Daraja natijasiga mos guruhlar" onClose={onClose} wide>
      {student.dealStatus !== "agreed" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {student.dealStatus === "declined"
            ? "Moliyachi bu o‘quvchi bilan kelisha olmagan (rad etilgan)."
            : "Moliyachi hali bu o‘quvchi bilan kelishmagan."}{" "}
          Guruhga qo‘shish mumkin, lekin avval kelishuvni tekshirib ko‘ring.
        </p>
      )}
      {(student.psychFlags ?? 0) > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          ⚑ So‘rovnomada {student.psychFlags} ta javob e’tibor talab qiladi — guruhga qo‘shishdan oldin o‘quvchi kartasini ko‘rib chiqing.
        </p>
      )}
      <ErrorNote message={error} />

      {!suggestions ? (
        <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : (
        <div className="space-y-5">
          {suggestions.map((item) => (
            <section key={item.subject}>
              <h4 className="mb-2 text-sm font-bold text-gray-900">
                {item.subject} <span className="font-normal text-gray-500">· {levelName(item.subject, item.level)}</span>
              </h4>
              {item.groups.length === 0 ? (
                <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-500">
                  Bu daraja uchun bo‘sh joyli guruh yo‘q. “Guruhlar” bo‘limida yangi guruh oching.
                </p>
              ) : (
                <ul className="space-y-2">
                  {item.groups.map((group) => (
                    <li key={group.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 px-4 py-3">
                      <div className="min-w-0">
                        <strong className="flex flex-wrap items-center gap-2 text-sm text-gray-900">
                          {group.name}
                          {group.nearest && <Badge className="bg-blue-100 text-blue-800">Yaqin daraja: {levelName(group.subject, group.level)}</Badge>}
                        </strong>
                        <small className="block text-gray-500">
                          {group.memberCount} / {group.capacity} o‘quvchi
                          {group.progress !== null && ` · reja ${group.unitsDone}/${group.unitsTotal} mavzu o‘tilgan`}
                        </small>
                        {group.warning && <small className="mt-1 block text-amber-700">⚠ {group.warning}</small>}
                      </div>
                      <button
                        type="button"
                        disabled={busyGroup === group.id || added.includes(group.id)}
                        onClick={() => void add(group.id)}
                        className={primaryButton}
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
    </Dialog>
  );
}
