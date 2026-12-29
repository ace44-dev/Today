import { useCallback, useEffect, useState, type FormEvent } from "react";
import MoneyInput from "../components/MoneyInput";
import DayInput from "../components/DayInput";
import { Dialog, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";
import {
  PAY_KIND_LABEL, PHASE_LABEL, addProjectPayment, getProjectStudent, getProjectTeachers, leaveProjectStudent, restoreProjectStudent,
  tashkentToday, updateProjectStudent, voidProjectPayment, type StudentDetail,
} from "../services/projectsApi";

/** Bitta loyiha o'quvchisining to'liq hisobi: oylar, to'lovlar, davomat; menejer va moliyachi amallari. */
export default function ProjectStudentDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const role = getUserRole();
  const canManage = role === "manager" || role === "head_manager" || role === "superadmin";
  const canMoney = role === "accountant" || role === "chief_accountant" || role === "superadmin";
  const [data, setData] = useState<StudentDetail | null>(null);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [teachers, setTeachers] = useState<{ id: number; fullName: string }[]>([]);
  const [startEdit, setStart] = useState("");

  const load = useCallback(() => getProjectStudent(id).then(setData).catch((err: Error) => setError(err.message)), [id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (canManage) getProjectTeachers().then(setTeachers).catch(() => undefined); }, [canManage]);
  const changed = () => { load(); onChanged(); };
  const act = (fn: () => Promise<unknown>) => fn().then(changed).catch((err: Error) => setError(err.message));

  if (!data) return <Dialog title="Öquvçi" onClose={onClose}>{error ? <p className="text-sm text-red-700">{error}</p> : <p className="text-sm text-gray-500">Yuklanmoqda…</p>}</Dialog>;
  const { student: s, project: p, periods, payments, totals } = data;
  const present = data.attendance.filter((a) => a.present).length;
  const start = startEdit || s.startDate;

  return (
    <Dialog title={s.fullName} description={`${p.name} · ${s.startDate.split("-").reverse().join(".")} dan · ${PHASE_LABEL[s.phase]}${s.leftAt ? ` (${s.leftAt.split("-").reverse().join(".")})` : ""}${s.groupName ? ` · guruhi: ${s.groupName}` : ""}`} onClose={onClose} large>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-3 sm:grid-cols-4">
        <Fact label="Jami tuşdi" value={money(totals.received)} />
        <Fact label="Öquvçi tölamagan" value={totals.owedByStudent ? money(totals.owedByStudent) : "Yöq"} tone={totals.owedByStudent ? "red" : undefined} />
        <Fact label="Davlatdan kutilmoqda" value={totals.owedByState ? money(totals.owedByState) : "Yöq"} tone={totals.owedByState ? "amber" : undefined} />
        <Fact label="Öqituvçiga yozilgan" value={money(totals.teacher)} />
      </div>

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <span className="basis-full text-gray-600">Kurs narxi {money(s.coursePrice)} / oy · Davlat {money(s.stateMonthly)} / oy · Davomat: {present} / {data.attendance.length} kun keldi</span>
        {canManage && (
          <form className="flex items-center gap-2 text-gray-700" onSubmit={(e) => { e.preventDefault(); act(() => updateProjectStudent(s.id, { startDate: start })); }}>
            <label className="flex items-center gap-2">Boşlangan kuni
              <DayInput required className={`${inputClass} w-36`} value={start} max={tashkentToday()} onChange={setStart} />
            </label>
            {start !== s.startDate && <button type="submit" className={secondaryButton}>Saqlaş</button>}
          </form>
        )}
        {canManage && (
          <label className="flex items-center gap-2 text-gray-700">Öqituvçi
            <select className={`${inputClass} w-auto`} value={s.teacherUserId ?? 0} onChange={(e) => act(() => updateProjectStudent(s.id, { teacherUserId: Number(e.target.value) || null }))}>
              <option value={0}>Biriktirilmagan</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </select>
          </label>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-200">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
            <tr><th className="px-3 py-2">Oy</th><th className="px-3 py-2">Kim tölaydi</th><th className="px-3 py-2 text-right">Davomat</th><th className="px-3 py-2 text-right">Kutilgan</th><th className="px-3 py-2 text-right">Tuşdi</th><th className="px-3 py-2 text-right">Öqituvçiga</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {periods.map((r) => {
              const today = tashkentToday();
              const now = r.from <= today && today <= r.to;
              const short = r.received < r.due && r.from <= today;
              if (r.settled) return (
                <tr key={r.no} className="text-gray-400">
                  <td className="px-3 py-2"><b>{r.no}-oy</b><div className="text-xs">{r.from} — {r.to}</div></td>
                  <td className="px-3 py-2">{r.kind === "self" ? "Öquvçi" : "Davlat"}</td>
                  <td colSpan={4} className="px-3 py-2 text-right text-xs">Tizimgaça yopilgan: bu oy uçun pul kutilmaydi</td>
                </tr>
              );
              return (
                <tr key={r.no} className={now ? "bg-green-50/50" : undefined}>
                  <td className="px-3 py-2"><b>{r.no}-oy</b><div className="text-xs text-gray-500">{r.from} — {r.to}</div></td>
                  <td className="px-3 py-2">{r.kind === "self" ? "Öquvçi" : <>Davlat{r.expectedDiff > 0 && <span className="text-xs text-gray-500"> + öquvçi farqi</span>}</>}</td>
                  <td className={`px-3 py-2 text-right ${r.attendancePct !== null && r.attendancePct < p.minAttendancePct ? "font-semibold text-red-700" : ""}`}>{r.attendancePct === null ? "belgilanmagan" : `${r.attendancePct} %`}</td>
                  <td className="px-3 py-2 text-right">{money(r.due)}{r.kind === "state" && <div className="text-xs text-gray-500">{r.ended ? `davlat ${money(r.expectedState)}` : `davlat ${money(Math.min(s.coursePrice, s.stateMonthly))} gaça`}</div>}</td>
                  <td className={`px-3 py-2 text-right ${short ? "font-semibold text-red-700" : ""}`}>{money(r.received)}</td>
                  <td className="px-3 py-2 text-right">{r.teacher ? <>{money(r.teacher)}<div className="text-xs text-gray-500">{r.teacherMonth} oyligida</div></> : <span className="text-xs text-gray-400">{!r.ended ? "oy tugamagan" : r.net <= 0 ? "pul tuşmagan" : r.kind === "self" && r.attendancePct === null ? "davomat belgilanmagan" : "—"}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-gray-500">Öqituvçi faqat tuşgan puldan (bank ayirmalaridan keyin) {p.teacherPct} % oladi. Öquvçi özi tölaydigan oylarda bu summa davomatga köpaytiriladi; davomat belgilanmagan oyga öqituvçiga yozilmaydi.</p>

      <div className="flex items-center justify-between">
        <h4 className="font-bold text-gray-900">Tölovlar</h4>
        {canMoney && <button type="button" className={primaryButton} onClick={() => setPaying(true)}>Tölov kiritiş</button>}
      </div>
      {payments.length === 0 ? <p className="text-sm text-gray-500">Hali tölov kiritilmagan.</p> : (
        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
          {payments.map((pay) => (
            <li key={pay.id} className={`flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm ${pay.voidedAt ? "opacity-50" : ""}`}>
              <span className="w-24 text-gray-500">{pay.paidOn}</span>
              <span className="flex-1">{PAY_KIND_LABEL[pay.kind]}{pay.periodNo ? `, ${pay.periodNo}-oy` : ""} · {pay.method === "bank" ? `bank (−${pay.deductionPct} %)` : "naqd"}
                {pay.voidedAt && <span className="text-red-700"> · bekor qilingan: {pay.voidReason}</span>}
              </span>
              <b>{money(pay.amount)}</b>
              {pay.method === "bank" && !pay.voidedAt && <span className="text-xs text-gray-500">sof {money(pay.net)}</span>}
              {canMoney && !pay.voidedAt && (
                <button type="button" className="text-xs font-semibold text-red-700 hover:underline" onClick={() => {
                  const reason = window.prompt("Nega bekor qilinyapti?");
                  if (reason && reason.trim().length >= 3) act(() => voidProjectPayment(pay.id, reason));
                }}>Bekor qiliş</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
          {s.status === "left"
            ? <button type="button" className={secondaryButton} onClick={() => act(() => restoreProjectStudent(s.id))}>Qayta tiklaş</button>
            : <button type="button" className={secondaryButton} onClick={() => setLeaving(true)}>Loyihadan çiqdi</button>}
        </div>
      )}

      {paying && <PaymentDialog data={data} onClose={() => setPaying(false)} onSaved={() => { setPaying(false); changed(); }} />}
      {leaving && <LeaveDialog groupName={s.studentId ? s.groupName : null} minDate={s.startDate} onClose={() => setLeaving(false)}
        onSave={(date, note, continueRegular) => leaveProjectStudent(s.id, date, note, continueRegular).then(() => { setLeaving(false); changed(); })} />}
    </Dialog>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: "red" | "amber" }) {
  return (
    <div className="rounded-xl border border-gray-200 px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-0.5 text-lg font-bold ${tone === "red" ? "text-red-700" : tone === "amber" ? "text-amber-700" : "text-gray-900"}`}>{value}</div>
    </div>
  );
}

function PaymentDialog({ data, onClose, onSaved }: { data: StudentDetail; onClose: () => void; onSaved: () => void }) {
  const { student: s, project: p, periods } = data;
  const statePeriods = periods.filter((r) => r.kind === "state");
  const firstOpenState = statePeriods.find((r) => r.ended && r.receivedState < r.expectedState) ?? statePeriods[0];
  const selfLeft = periods.filter((r) => r.kind === "self").reduce((a, r) => a + Math.max(0, r.due - r.received), 0);
  const [kind, setKind] = useState<"self" | "diff" | "state">(p.selfMonths > 0 && selfLeft > 0 ? "self" : "state");
  const [periodNo, setPeriodNo] = useState(firstOpenState?.no ?? 0);
  const [method, setMethod] = useState<"bank" | "cash">("bank");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(tashkentToday());
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const period = statePeriods.find((r) => r.no === periodNo);
  const hint = kind === "self" ? selfLeft : kind === "state" ? Math.max(0, (period?.expectedState ?? 0) - (period?.receivedState ?? 0)) : Math.max(0, (period?.expectedDiff ?? 0) - (period?.receivedDiff ?? 0));
  const value = Number(amount) || 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      await addProjectPayment({ studentId: s.id, kind, periodNo: kind === "self" ? null : periodNo, method: kind === "state" ? "bank" : method, amount: value, paidOn, note: note || undefined });
      onSaved();
    } catch (err) { setError((err as Error).message); setSaving(false); }
  };

  return (
    <Dialog title="Loyiha tölovi" description={s.fullName} onClose={onClose} onSubmit={submit}>
      <div className="grid gap-2 sm:grid-cols-3">
        {(["self", "diff", "state"] as const).filter((k) => k !== "self" || p.selfMonths > 0).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-xl border px-3 py-2 text-sm font-semibold ${kind === k ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 text-gray-600"}`}>{PAY_KIND_LABEL[k]}</button>
        ))}
      </div>
      {kind !== "self" && (
        <label className="block text-sm font-medium text-gray-700">Qaysi oy uçun
          <select className={`${inputClass} mt-1`} value={periodNo} onChange={(e) => setPeriodNo(Number(e.target.value))}>
            {statePeriods.map((r) => <option key={r.no} value={r.no}>{r.no}-oy ({r.from} — {r.to})</option>)}
          </select>
        </label>
      )}
      {kind !== "state" && (
        <div className="flex gap-2">
          {(["bank", "cash"] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMethod(m)} className={`flex-1 rounded-xl border px-3 py-2 text-sm font-semibold ${method === m ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 text-gray-600"}`}>{m === "bank" ? "Bank (Yonda)" : "Naqd"}</button>
          ))}
        </div>
      )}
      <label className="block text-sm font-medium text-gray-700">Summa
        <MoneyInput required min={1} className={`${inputClass} mt-1`} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </label>
      {hint > 0 && <button type="button" className="text-xs font-semibold text-green-700 hover:underline" onClick={() => setAmount(String(hint))}>Qolgan summa: {money(hint)}</button>}
      {(kind === "state" || method === "bank") && value > 0 && <p className="text-xs text-gray-500">Bankdan {p.deductionPct} % ayiriladi, markazga sof {money(Math.round(value * (1 - p.deductionPct / 100)))} tuşadi.</p>}
      <label className="block text-sm font-medium text-gray-700">Tölangan kun
        <DayInput required className={`${inputClass} mt-1`} value={paidOn} max={tashkentToday()} onChange={(v) => setPaidOn(v)} />
      </label>
      <label className="block text-sm font-medium text-gray-700">Izoh
        <input className={`${inputClass} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving || value <= 0}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}

function LeaveDialog({ groupName, minDate, onClose, onSave }: {
  /** Markazdagi guruhdan o'tkazilgan bo'lsa guruh nomi: shunda oddiy kursda davom etishini belgilash mumkin. */
  groupName: string | null; minDate: string; onClose: () => void; onSave: (date: string, note: string, continueRegular: boolean) => Promise<unknown>;
}) {
  const [date, setDate] = useState(tashkentToday());
  const [note, setNote] = useState("");
  const [continueRegular, setContinueRegular] = useState(false);
  const [error, setError] = useState("");
  return (
    <Dialog title="Loyihadan çiqdi" description="Ketgan kunidan keyingi davlat oylari hisobdan olinadi. Özi tölaydigan oylar qoladi." onClose={onClose}
      onSubmit={(e) => { e.preventDefault(); onSave(date, note, continueRegular).catch((err: Error) => setError(err.message)); }}>
      <label className="block text-sm font-medium text-gray-700">Ketgan kuni
        <DayInput required className={`${inputClass} mt-1`} value={date} min={minDate} max={tashkentToday()} onChange={setDate} />
      </label>
      <label className="block text-sm font-medium text-gray-700">Sababi
        <input required minLength={3} className={`${inputClass} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {groupName && (
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 px-3 py-2.5">
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-green-700" checked={continueRegular} onChange={(e) => setContinueRegular(e.target.checked)} />
          <span className="text-sm text-gray-700"><b className="block text-gray-900">Oddiy kursda öqişni davom ettiradi</b>
            «{groupName}» guruhida qoladi: ketgan oyidan oddiy oylik tölov yana hisoblanadi.</span>
        </label>
      )}
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton}>Saqlaş</button>
      </div>
    </Dialog>
  );
}
