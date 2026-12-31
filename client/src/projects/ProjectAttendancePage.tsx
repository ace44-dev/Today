import { useEffect, useState, type ReactNode } from "react";
import { CalendarCheck, Check, X } from "lucide-react";
import { EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";
import { getProjectAttendance, saveProjectAttendance, tashkentToday, type AttendanceRow } from "../services/projectsApi";
import DayInput from "../components/DayInput";

/** Kunlik davomat: o'qituvchi (kechiksa menejer) guruh jurnalida olgani o'zi tushadi; jurnalda yo'q kunni menejer belgilaydi. */
export default function ProjectAttendancePage({ nav }: { nav?: ReactNode } = {}) {
  const canMark = ["manager", "head_manager"].includes(getUserRole() ?? "");
  const [day, setDay] = useState(tashkentToday());
  const [rows, setRows] = useState<AttendanceRow[] | null>(null);
  const [marks, setMarks] = useState<Record<number, boolean>>({});
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getProjectAttendance(day).then((list) => {
      if (!alive) return;
      setRows(list);
      setMarks(Object.fromEntries(list.filter((r) => r.present !== null).map((r) => [r.id, Boolean(r.present)])));
      setError(""); setSaved("");
    }).catch((err: Error) => alive && setError(err.message));
    return () => { alive = false; };
  }, [day]);

  const fromJournal = (r: AttendanceRow) => r.source === "journal";
  const unmarked = rows?.filter((r) => marks[r.id] === undefined).length ?? 0;
  const save = async () => {
    if (!rows) return;
    setSaving(true); setError(""); setSaved("");
    try {
      const list = rows.filter((r) => marks[r.id] !== undefined && !fromJournal(r)).map((r) => ({ studentId: r.id, present: marks[r.id] }));
      const res = await saveProjectAttendance(day, list);
      setSaved(`${res.saved} ta öquvçi saqlandi.`);
    } catch (err) { setError((err as Error).message); }
    setSaving(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader icon={<CalendarCheck className="h-5 w-5" />} title="Kunlik davomat"
        description="Öqituvçi (keçiksa menejer) guruh jurnalida olgan davomat şu yerga özi tuşadi. Jurnalda yöq kunlarni qölda belgilang."
        actions={<DayInput className={`${inputClass} w-auto`} value={day} max={tashkentToday()} onChange={(v) => v && setDay(v)} aria-label="Kun" />} />
      {nav}
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!rows && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {rows && rows.length === 0 && <EmptyState icon={<CalendarCheck className="h-6 w-6" />} title="Bu kunda öqiydigan öquvçi yöq" text="Loyiha öquvçilari boşlagan kunidan loyiha tugaguncha şu yerda çiqadi." />}
      {rows && rows.length > 0 && (
        <>
          {canMark && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={secondaryButton} onClick={() => setMarks((m) => ({ ...m, ...Object.fromEntries(rows.filter((r) => !fromJournal(r)).map((r) => [r.id, true])) }))}>Hammasi keldi</button>
              <span className="text-sm text-gray-500">{unmarked ? `${unmarked} ta öquvçi belgilanmagan` : "Hammasi belgilandi"}</span>
              <button type="button" className={`${primaryButton} ml-auto`} disabled={saving} onClick={save}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
            </div>
          )}
          {saved && <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">{saved}</p>}
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
            {rows.map((r) => {
              const v = marks[r.id];
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <b className="text-gray-900">{r.fullName}</b>
                    <div className="text-xs text-gray-500">{[r.projectName, r.subject, r.teacherName].filter(Boolean).join(", ")}</div>
                    {fromJournal(r) && <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">Guruh jurnalidan</span>}
                  </div>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={!canMark || fromJournal(r)} onClick={() => setMarks((m) => ({ ...m, [r.id]: true }))} aria-pressed={v === true}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold ${v === true ? "border-green-600 bg-green-600 text-white" : "border-gray-200 text-gray-600"}`}><Check size={16} />Keldi</button>
                    <button type="button" disabled={!canMark || fromJournal(r)} onClick={() => setMarks((m) => ({ ...m, [r.id]: false }))} aria-pressed={v === false}
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold ${v === false ? "border-red-600 bg-red-600 text-white" : "border-gray-200 text-gray-600"}`}><X size={16} />Kelmadi</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
