import { useCallback, useEffect, useState, type ReactNode } from "react";
import MonthSwitch from "../admin/MonthSwitch";
import { Scale } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import { Dialog, EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";
import {
  getProjectSummary, getProjectSverka, getProjectTeacherEarnings, payProjectTeacher, thisMonth,
  type Summary, type Sverka, type TeacherEarning,
} from "../services/projectsApi";

/** Loyihalar puli: oy bo'yicha sverka (kutilgan va tushgan), pul qayerga ketgani va o'qituvchi ulushi. */
export default function ProjectMoneyPage({ nav }: { nav?: ReactNode } = {}) {
  const canPay = ["accountant", "chief_accountant", "superadmin"].includes(getUserRole() ?? "");
  const [month, setMonth] = useState(thisMonth());
  const [tab, setTab] = useState<"sverka" | "teachers">("sverka");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [sverka, setSverka] = useState<Sverka | null>(null);
  const [teachers, setTeachers] = useState<TeacherEarning[] | null>(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<TeacherEarning | null>(null);

  const load = useCallback(() => {
    setError("");
    Promise.all([getProjectSummary(month), getProjectSverka(month), getProjectTeacherEarnings(month)])
      .then(([a, b, c]) => { setSummary(a); setSverka(b); setTeachers(c); })
      .catch((err: Error) => setError(err.message));
  }, [month]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-5">
      <PageHeader icon={<Scale className="h-5 w-5" />} title="Loyihalar puli"
        description="Oddiy kurslar kassasidan alohida. Davlatdan va öquvçidan kutilgan pul, haqiqatda tuşgani va qayerga ketgani."
        actions={<MonthSwitch value={month} onChange={setMonth} />} />
      {nav}
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {summary && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Card label="Şu oy tuşdi" value={money(summary.monthly.gross)} hint={`Davlat ${money(summary.monthly.fromState)}, öquvçilar ${money(summary.monthly.fromStudents)}`} />
            <Card label="Bank ayirmalari" value={money(summary.monthly.deductions)} hint="Soliq va Yonda komissiyasi" />
            <Card label="Öquvçilar tölamagan" value={money(summary.owedByStudents)} tone={summary.owedByStudents ? "red" : undefined} hint={`${summary.active} ta öquvçi öqiyapti`} />
            <Card label="Davlatdan kutilmoqda" value={money(summary.owedByState)} tone={summary.owedByState ? "amber" : undefined} hint="Tugagan oylar uçun" />
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <h3 className="font-bold text-gray-900">Loyihalar boşidan beri</h3>
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
              <Line label="Tuşgan pul" value={summary.total.gross} />
              <Line label="Bank ayirmalari" value={-summary.total.deductions} />
              <Line label="Öqituvçilarga" value={-summary.total.teacher} />
              <Line label="Markazga qoldi" value={summary.total.center} strong />
            </div>
          </div>
        </>
      )}

      <div className="flex gap-2">
        <button type="button" className={tab === "sverka" ? primaryButton : secondaryButton} onClick={() => setTab("sverka")}>Sverka</button>
        <button type="button" className={tab === "teachers" ? primaryButton : secondaryButton} onClick={() => setTab("teachers")}>Öqituvçi ulushi</button>
      </div>

      {tab === "sverka" && sverka && (sverka.rows.length === 0
        ? <EmptyState icon={<Scale className="h-6 w-6" />} title="Bu oyda tugaydigan davr yöq" text="Sverka öquvçining har bir loyiha oyi tugagan oyda çiqadi." />
        : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
                <tr><th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Oy</th><th className="px-4 py-3 text-right">Davomat</th><th className="px-4 py-3 text-right">Davlat: kutilgan / tuşdi</th><th className="px-4 py-3 text-right">Öquvçi: kutilgan / tuşdi</th><th className="px-4 py-3 text-right">Yetmayapti</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sverka.rows.map((r) => (
                  <tr key={`${r.studentId}-${r.no}`}>
                    <td className="px-4 py-3"><b>{r.fullName}</b><div className="text-xs text-gray-500">{[r.projectName, r.teacherName].filter(Boolean).join(", ")}</div></td>
                    <td className="px-4 py-3">{r.no}-oy<div className="text-xs text-gray-500">{r.from} — {r.to}</div></td>
                    <td className={`px-4 py-3 text-right ${r.attendancePct !== null && r.attendancePct < r.minAttendancePct ? "font-semibold text-red-700" : ""}`}>{r.attendancePct === null ? "—" : `${r.attendancePct} %`}</td>
                    <td className="px-4 py-3 text-right">{r.kind === "state" ? `${money(r.expectedState)} / ${money(r.receivedState)}` : "—"}</td>
                    <td className="px-4 py-3 text-right">{r.kind === "self" ? `${money(r.due)} / ${money(r.received)}` : r.expectedDiff ? `${money(r.expectedDiff)} / ${money(r.receivedDiff)}` : "—"}</td>
                    <td className={`px-4 py-3 text-right ${r.gap ? "font-semibold text-red-700" : "text-gray-400"}`}>{r.gap ? money(r.gap) : "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 font-semibold">
                <tr><td className="px-4 py-3" colSpan={3}>Jami</td>
                  <td className="px-4 py-3 text-right">{money(sverka.totals.expectedState)} / {money(sverka.totals.receivedState)}</td>
                  <td className="px-4 py-3 text-right">{money(sverka.totals.due - sverka.totals.expectedState)} / {money(sverka.totals.received - sverka.totals.receivedState)}</td>
                  <td className="px-4 py-3 text-right text-red-700">{money(sverka.totals.gap)}</td></tr>
              </tfoot>
            </table>
          </div>
        ))}

      {tab === "teachers" && teachers && (teachers.length === 0
        ? <EmptyState icon={<Scale className="h-6 w-6" />} title="Bu oyda öqituvçiga hisoblangan pul yöq" text="Öqituvçi ulushi loyiha oyi tugab, pul tuşgaç yoziladi." />
        : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              <Card label="Hozir beriladi" value={money(teachers.reduce((a, t) => a + Math.max(0, t.left), 0))} hint="Pul tuşgan, hali berilmagan" />
              <Card label="Pul tuşgaç beriladi" value={money(teachers.reduce((a, t) => a + t.later, 0))} tone={teachers.some((t) => t.later > 0) ? "amber" : undefined} hint="Davlat yoki öquvçi puli kutilmoqda" />
              <Card label="Bu oy berilgan" value={money(teachers.reduce((a, t) => a + t.paid, 0))} />
            </div>
            {teachers.map((t) => (
              <details key={t.teacherUserId} className="rounded-2xl border border-gray-200 bg-white">
                <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3">
                  <b className="flex-1 text-gray-900">{t.teacherName}</b>
                  <span className="text-sm text-gray-600">Hisoblandi <b className="text-gray-900">{money(t.earned)}</b></span>
                  {t.later > 0 && <span className="text-sm text-amber-700">Pul tuşgaç: {money(t.later)}</span>}
                  <span className="text-sm text-gray-600">Berildi {money(t.paid)}</span>
                  {(t.earned > 0 || t.paid > 0) && <span className={`text-sm font-semibold ${t.left > 0 ? "text-amber-700" : t.left < 0 ? "text-red-700" : "text-green-700"}`}>{t.left > 0 ? `Qoldi ${money(t.left)}` : t.left < 0 ? `Ortiqça berilgan ${money(-t.left)}` : "To‘liq berildi"}</span>}
                  {canPay && t.left > 0 && <button type="button" className={primaryButton} onClick={(e) => { e.preventDefault(); setPaying(t); }}>Berildi deb belgilaş</button>}
                </summary>
                {t.items.length > 0 && <p className="border-t border-gray-100 bg-gray-50 px-4 py-1.5 text-xs font-semibold text-gray-500">Hozir beriladi: pul tuşgan</p>}
                <ul className="divide-y divide-gray-100 border-t border-gray-100 text-sm">
                  {t.items.map((i) => (
                    <li key={`${i.studentId}-${i.no}`} className="flex flex-wrap gap-3 px-4 py-2">
                      <span className="flex-1">{i.fullName} · {i.projectName}, {i.no}-oy ({i.kind === "self" ? `öquvçi tölagan, davomat ${i.attendancePct ?? 0} %` : "davlat"})</span>
                      <span className="text-gray-500">sof {money(i.net)} × {i.teacherPct} %</span>
                      <b>{money(i.amount)}</b>
                    </li>
                  ))}
                </ul>
                {t.laterItems.length > 0 && <>
                  <p className="border-t border-gray-100 bg-amber-50 px-4 py-1.5 text-xs font-semibold text-amber-800">Keyin beriladi: pul tuşişi kutilmoqda</p>
                  <ul className="divide-y divide-gray-100 text-sm">
                    {t.laterItems.map((i) => (
                      <li key={`l-${i.studentId}-${i.no}`} className="flex flex-wrap gap-3 px-4 py-2">
                        <span className="flex-1">{i.fullName} · {i.projectName}, {i.no}-oy · {i.waitingFor} kutilmoqda{i.kind === "self" && (i.estimated ? " · davomat hali yöq, töliq hisoblandi" : ` · davomat ${i.attendancePct} %`)}</span>
                        <span className="text-gray-500">tuşmagan {money(i.missing)}</span>
                        <b className="text-amber-700">{money(i.amount)}</b>
                      </li>
                    ))}
                  </ul>
                </>}
              </details>
            ))}
          </div>
        ))}

      {paying && <PayoutDialog row={paying} month={month} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); load(); }} />}
    </div>
  );
}

function Card({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "red" | "amber" }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 text-xl font-bold ${tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-gray-900"}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-500">{hint}</div>}
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: number; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`${strong ? "text-lg font-bold text-green-700" : "font-semibold text-gray-900"}`}>{value < 0 ? `− ${money(-value)}` : money(value)}</div>
    </div>
  );
}

function PayoutDialog({ row, month, onClose, onSaved }: { row: TeacherEarning; month: string; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(Math.round(row.left)));
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <Dialog title="Loyiha ulushi berildi" description={`${row.teacherName}, ${month}`} onClose={onClose} onSubmit={(e) => {
      e.preventDefault(); setSaving(true); setError("");
      payProjectTeacher(row.teacherUserId, month, Number(amount)).then(onSaved).catch((err: Error) => { setError(err.message); setSaving(false); });
    }}>
      <label className="block text-sm font-medium text-gray-700">Berilgan summa
        <MoneyInput required min={1} max={Math.round(row.left)} className={`${inputClass} mt-1`} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      <p className="text-xs text-gray-500">Kö‘pi bilan {money(Math.round(row.left))}. Bu summa oddiy kurslar oyligiga qöşilmaydi.</p>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}
