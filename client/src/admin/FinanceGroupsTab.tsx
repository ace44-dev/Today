import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, CircleDashed, CircleMinus, CircleX, Landmark, UsersRound } from "lucide-react";
import { getGroupStatus, type GroupStatus, type StudentPayStatus } from "../services/academicApi";
import { ErrorNote } from "./studentUi";
import { EmptyState, money } from "./ui";
import { SearchBox } from "./listControls";
import MonthSwitch from "./MonthSwitch";
import { currentMonth } from "./monthPeriod";
import { hasText } from "../lib/alphabetFold";

const STATUS: Record<StudentPayStatus, { label: string; chip: string; Icon: typeof CheckCircle2 }> = {
  paid: { label: "Tölagan", chip: "bg-emerald-50 text-emerald-700", Icon: CheckCircle2 },
  partial: { label: "Qisman", chip: "bg-amber-50 text-amber-700", Icon: CircleDashed },
  unpaid: { label: "Tölamagan", chip: "bg-red-50 text-red-700", Icon: CircleX },
  project: { label: "2+6", chip: "bg-indigo-50 text-indigo-700", Icon: Landmark },
  nofee: { label: "Narx yöq", chip: "bg-gray-100 text-gray-600", Icon: CircleMinus },
};

/** Moliya: guruhlar bo'yicha shu oy kim to'lagan, kim to'lamagan. To'lamaganlari bor guruhlar tepada ochiq turadi. */
export default function FinanceGroupsTab() {
  const [period, setPeriod] = useState(currentMonth());
  const [data, setData] = useState<{ groups: GroupStatus[]; expected: number; paid: number } | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [closed, setClosed] = useState<Set<number>>(new Set());
  const [opened, setOpened] = useState<Set<number>>(new Set());

  useEffect(() => {
    let alive = true;
    setData(null); setError(""); setClosed(new Set()); setOpened(new Set());
    getGroupStatus(period).then((next) => { if (alive) setData(next); }).catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); });
    return () => { alive = false; };
  }, [period]);

  const needle = query.trim().toLowerCase();
  const groups = useMemo(() => (data?.groups ?? []).map((group) => ({
    ...group,
    students: group.students.filter((s) => (!onlyOpen || s.status === "unpaid" || s.status === "partial") && (!needle || hasText(s.fullName, needle) || s.phone.includes(needle))),
  })).filter((group) => group.students.length > 0 || (!needle && !onlyOpen)), [data, needle, onlyOpen]);

  const percent = data && data.expected > 0 ? Math.round((data.paid / data.expected) * 100) : 0;
  const isOpen = (group: GroupStatus) => (needle || onlyOpen ? true : opened.has(group.groupId) || (group.unpaidCount + group.partialCount > 0 && !closed.has(group.groupId)));
  const toggle = (group: GroupStatus) => {
    const open = isOpen(group);
    (open ? setClosed : setOpened)((current) => new Set(current).add(group.groupId));
    (open ? setOpened : setClosed)((current) => { const next = new Set(current); next.delete(group.groupId); return next; });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <MonthSwitch value={period} onChange={setPeriod} />
        <SearchBox value={query} onChange={setQuery} placeholder="Öquvçi yoki telefon" label="Guruhlarda qidiriş" className="w-60" />
        <button type="button" aria-pressed={onlyOpen} onClick={() => setOnlyOpen((v) => !v)}
          className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${onlyOpen ? "border-red-500 bg-red-500 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>Faqat tölamaganlar</button>
      </div>

      <ErrorNote message={error} />

      {data && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
            <div><div className="text-xs font-bold uppercase tracking-wide text-gray-500">Yiğilgan / kutilgan</div>
              <div className="text-2xl font-extrabold text-gray-900 tabular-nums">{money(data.paid)} <span className="text-base font-semibold text-gray-400">/ {money(data.expected)}</span></div></div>
            <div className="text-right"><div className="text-xs font-bold uppercase tracking-wide text-gray-500">Qarz</div>
              <div className={`text-2xl font-extrabold tabular-nums ${data.expected - data.paid > 0 ? "text-red-600" : "text-emerald-600"}`}>{money(Math.max(data.expected - data.paid, 0))}</div></div>
          </div>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`${percent}% yiğilgan`}><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(percent, 100)}%` }} /></div>
        </section>
      )}

      {!data && !error ? <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        : data && groups.length === 0 ? <div className="rounded-2xl border border-gray-200 bg-white"><EmptyState icon={<UsersRound size={32} />} title="Guruh topilmadi" text={needle || onlyOpen ? "Filtrni özgartirib köring." : "Sizga biriktirilgan guruh yöq."} /></div>
        : <ul className="space-y-3">
          {groups.map((group) => {
            const open = isOpen(group);
            const total = group.paidCount + group.partialCount + group.unpaidCount;
            const done = total > 0 && group.paidCount === total;
            return (
              <li key={group.groupId} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <button type="button" onClick={() => toggle(group)} aria-expanded={open} className="flex w-full flex-wrap items-center gap-x-5 gap-y-2 px-5 py-4 text-left hover:bg-gray-50">
                  <ChevronDown size={18} className={`text-gray-400 transition ${open ? "" : "-rotate-90"}`} />
                  <span className="min-w-0 flex-1 basis-48"><b className="block truncate text-gray-900">{group.name}</b><small className="text-gray-500">{group.subject} · {group.teacher}</small></span>
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    {(total > 0 || !group.otherCount) && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">{group.paidCount} tölagan</span>}
                    {group.partialCount > 0 && <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">{group.partialCount} qisman</span>}
                    {group.unpaidCount > 0 && <span className="rounded-full bg-red-50 px-2.5 py-1 text-red-700">{group.unpaidCount} tölamagan</span>}
                    {(group.otherCount ?? 0) > 0 && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600" title="2+6 öquvçilari yoki guruhda narx qöyilmagan: bu oy tölov kutilmaydi">{group.otherCount} tölov kutilmaydi</span>}
                  </span>
                  <span className="w-44 text-right text-sm tabular-nums"><b className={done ? "text-emerald-700" : "text-gray-900"}>{money(group.paid)}</b><small className="block text-gray-400">/ {money(group.expected)}</small></span>
                </button>
                {open && (
                  <ul className="divide-y divide-gray-100 border-t border-gray-100">
                    {group.students.map((student) => {
                      const meta = STATUS[student.status];
                      return (
                        <li key={student.studentId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-3 pl-14 text-sm sm:grid-cols-[minmax(0,1fr)_150px_170px_120px]">
                          <span className="min-w-0"><b className="block truncate text-gray-900">{student.fullName}</b><small className="text-gray-500">{student.phone || "—"}</small></span>
                          <span className="hidden text-right tabular-nums text-gray-500 sm:block">{student.status === "nofee" || student.status === "project" ? "—" : money(student.expected)}</span>
                          <span className="text-right tabular-nums font-semibold text-gray-900">{money(student.paid)}</span>
                          <span className={`inline-flex items-center justify-center gap-1 justify-self-end rounded-full px-3 py-1 text-xs font-bold ${meta.chip}`}><meta.Icon size={13} /> {meta.label}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>}
    </div>
  );
}
