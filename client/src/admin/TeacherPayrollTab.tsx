import { useCallback, useEffect, useState } from "react";
import { Check, ChevronDown, GraduationCap } from "lucide-react";
import { getTeacherPayroll, setTeacherShare, type PayrollStudent, type PayrollTeacher } from "../services/academicApi";
import { ErrorNote } from "./studentUi";
import { EmptyState, money } from "./ui";
import MonthSwitch from "./MonthSwitch";
import { currentMonth } from "./monthPeriod";

const PRESETS = [40, 50];

/** Bir o'quvchi uchun foiz: tayyor 40 / 50 tugmalari yoki qo'lda yoziladi. Saqlanmagan o'zgarish "Saqlaş" bilan tasdiqlanadi. */
function ShareEditor({ groupId, student, onSaved }: { groupId: number; student: PayrollStudent; onSaved: () => void }) {
  const [text, setText] = useState(String(student.pct));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setText(String(student.pct)), [student.pct]);
  const value = Number(text);
  const valid = text.trim() !== "" && Number.isFinite(value) && value >= 0 && value <= 100;
  const dirty = valid && value !== student.pct;

  async function save() {
    setBusy(true); setError("");
    try { await setTeacherShare(groupId, student.studentId, value); onSaved(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bölmadi."); }
    finally { setBusy(false); }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {PRESETS.map((preset) => (
        <button key={preset} type="button" onClick={() => setText(String(preset))} aria-pressed={value === preset}
          className={`h-8 rounded-lg border px-2.5 text-xs font-bold transition ${value === preset ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}`}>{preset}%</button>
      ))}
      <span className="relative">
        <input type="number" inputMode="decimal" min={0} max={100} step="0.5" value={text} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && dirty && !busy) void save(); }} aria-label={`${student.fullName}: foiz`}
          className={`h-8 w-20 rounded-lg border bg-white pl-2.5 pr-6 text-right text-sm font-semibold tabular-nums ${valid ? "border-gray-200" : "border-red-400"}`} />
        <i className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs not-italic text-gray-400">%</i>
      </span>
      <button type="button" disabled={!dirty || busy} onClick={() => void save()} className="inline-flex h-8 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white disabled:bg-gray-200 disabled:text-gray-400">
        <Check size={14} />{busy ? "…" : "Saqlaş"}
      </button>
      {error && <span className="basis-full text-right text-xs text-red-600">{error}</span>}
    </div>
  );
}

/**
 * Superadmin: o'qituvchi oyligi = o'quvchi kelgan har dars × (kurs narxi ÷ 12,5 × o'quvchi foizi).
 * Kelmagan kun hisoblanmaydi: o'sha darsni support o'tsa, xuddi shu summa supportga yoziladi.
 */
export default function TeacherPayrollTab() {
  const [period, setPeriod] = useState(currentMonth());
  const [data, setData] = useState<{ teachers: PayrollTeacher[]; total: number; supports: PayrollTeacher[]; supportTotal: number } | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Set<number>>(new Set());

  const load = useCallback(() => {
    setError("");
    getTeacherPayroll(period).then(setData).catch((cause) => setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."));
  }, [period]);
  useEffect(() => { setData(null); load(); }, [load]);

  const toggle = (id: number) => setOpen((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <MonthSwitch value={period} onChange={setPeriod} />
        <p className="text-sm text-gray-500">Bir dars = kurs narxi ÷ 12,5 × öquvçi foizi. Öquvçi kelgan darslar hisoblanadi, kelmagan kunni support ötsa, puli supportga yoziladi.</p>
      </div>
      <ErrorNote message={error} />

      {data && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <div className="text-xs font-bold uppercase tracking-wide text-gray-500">O‘qituvçilarga jami oylik</div>
          <div className="mt-1 text-3xl font-extrabold tabular-nums text-gray-900">{money(data.total)}</div>
          <div className="mt-1 text-sm text-gray-500">{data.teachers.length} ta o‘qituvçi · support: {money(data.supportTotal ?? 0)} · KPI alohida hisoblanadi va ustiga qöşiladi</div>
        </section>
      )}

      {!data && !error ? <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        : data && data.teachers.length === 0 ? <div className="rounded-2xl border border-gray-200 bg-white"><EmptyState icon={<GraduationCap size={32} />} title="Hisob yöq" text="Bu oy uçun o‘qituvçiga biriktirilgan va narxi belgilangan guruh yöq." /></div>
        : <ul className="space-y-3">
          {data?.teachers.map((teacher) => {
            const isOpen = open.has(teacher.userId);
            return (
              <li key={teacher.userId} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <button type="button" onClick={() => toggle(teacher.userId)} aria-expanded={isOpen} className="flex w-full flex-wrap items-center gap-x-5 gap-y-1 px-5 py-4 text-left hover:bg-gray-50">
                  <ChevronDown size={18} className={`text-gray-400 transition ${isOpen ? "" : "-rotate-90"}`} />
                  <span className="min-w-0 flex-1 basis-48"><b className="block truncate text-gray-900">{teacher.fullName}</b><small className="text-gray-500">{teacher.groups.length} ta guruh · {teacher.studentCount} ta öquvçi · {teacher.attended ?? 0} dars hisoblandi{teacher.missed ? `, ${teacher.missed} ta kelmagan` : ""}</small></span>
                  <b className="text-lg tabular-nums text-emerald-700">{money(teacher.share)}</b>
                </button>
                {isOpen && (
                  <div className="space-y-4 border-t border-gray-100 px-5 py-4">
                    {teacher.groups.map((group) => (
                      <div key={group.groupId}>
                        <div className="mb-1 flex items-center justify-between text-xs font-bold uppercase tracking-wide text-gray-400">
                          <span>{group.name}</span><span>shu oy: {money(group.share)}</span>
                        </div>
                        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
                          {group.students.map((student) => (
                            <li key={student.studentId} className="grid items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm md:grid-cols-[minmax(0,1fr)_110px_minmax(0,auto)_150px_120px]">
                              <b className="truncate text-gray-900">{student.fullName}</b>
                              <span className="text-gray-500 tabular-nums md:text-right" title="Kurs narxi">{money(student.fee)}</span>
                              <ShareEditor groupId={group.groupId} student={student} onSaved={load} />
                              <span className="text-xs text-gray-500 tabular-nums md:text-right">1 dars {money(student.perLesson ?? 0)} · {student.attended ?? 0} keldi{student.missed ? ` · ${student.missed} kelmadi` : ""}</span>
                              <b className="tabular-nums text-gray-900 md:text-right">{money(student.share)}</b>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>}

      {data && (
        <section className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="text-sm font-bold text-gray-900">Support teacherlar</h3>
          <p className="mt-0.5 text-sm text-gray-500">O‘zlari ötgan qoldirilgan darslar uçun: har dars kurs narxi ÷ 12,5 × şu öquvçining foizi.</p>
          {data.supports.length === 0
            ? <p className="mt-3 text-sm text-gray-500">Bu oyda support ötgan qoldirilgan dars yöq.</p>
            : <ul className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100">
              {data.supports.map((sp) => (
                <li key={sp.userId} className="px-4 py-3 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <b className="text-gray-900">{sp.fullName}</b>
                    <b className="tabular-nums text-emerald-700">{money(sp.share)}</b>
                  </div>
                  <p className="mt-0.5 text-xs text-gray-500">{sp.attended} ta dars ötdi · {sp.groups.map((g) => g.name).join(", ")}</p>
                </li>
              ))}
            </ul>}
        </section>
      )}
    </div>
  );
}
