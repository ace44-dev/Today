import { getUserRole } from "../services/auth";
import { useCallback, useEffect, useState } from "react";
import {
  extendProbation, getProbation, levelLabel, markProbationPaid, probationAction, startProbation,
  type PayField, type ProbationOverview,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, inputClass, money, primaryButton, secondaryButton } from "./ui";
import MoneyInput from "../components/MoneyInput";
import ProbationTestPlan from "./ProbationTestPlan";

const SOURCE: Record<string, string> = { employee: "xodimga alohida", position: "lavozim bo‘yicha", global: "umumiy" };
const FIELDS: Array<{ key: PayField; label: string; unit: string }> = [
  { key: "monthlySalary", label: "Oylik", unit: "söm" },
  { key: "probationDays", label: "Sinov", unit: "kun" },
  { key: "probationDailyPay", label: "Demo kunlik pul", unit: "söm" },
  { key: "passPercent", label: "Ötiş foizi", unit: "%" },
];
const fmt = (key: PayField, v: number | null) => (v === null ? "belgilanmagan" : key === "monthlySalary" || key === "probationDailyPay" ? money(v) : String(v));

/** Xodim kartasidagi "Sinov" tabi: holat, kunlik to'lovlar, ishga qabul / yaramadi / ketdi. */
export default function ProbationPanel({ employeeId, onChanged }: { employeeId: number; onChanged: () => void }) {
  const [data, setData] = useState<ProbationOverview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canMarkPaid = ["superadmin", "accountant"].includes(getUserRole() ?? "");
  const canManage = ["superadmin", "hr"].includes(getUserRole() ?? "");
  const [days, setDays] = useState("");
  const [dailyPay, setDailyPay] = useState("");

  const load = useCallback(async () => {
    try { setData(await getProbation(employeeId)); } catch (err) { setError((err as Error).message); }
  }, [employeeId]);
  useEffect(() => { void load(); }, [load]);

  const run = async (job: () => Promise<unknown>, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true); setError("");
    try { await job(); await load(); onChanged(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  if (!data) return <>{error ? <ErrorNote message={error} /> : <p className="py-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>}</>;

  const active = data.rounds.find((r) => r.status === "active") ?? null;
  const last = data.rounds[data.rounds.length - 1] ?? null;
  const hired = data.rounds.some((r) => r.status === "hired");
  const paidDays = active ? data.payments.filter((p) => p.probationId === active.id).length : 0;
  const retriesLeft = (data.effective.maxRetries.value ?? 0) + 1 - data.rounds.length;
  const canStart = !active && !hired && data.status !== "dismissed";

  return (
    <div className="space-y-5">
      <ErrorNote message={error} />

      <div className="flex flex-wrap items-center gap-2">
        {active && <Badge className="bg-amber-50 text-amber-700">{active.round}-davr · sinovda</Badge>}
        {!active && hired && <Badge className="bg-green-50 text-green-700">Ishga olingan</Badge>}
        {!active && !hired && last?.status === "failed" && <Badge className="bg-red-50 text-red-700">Sinovdan o‘tmadi</Badge>}
        {!active && !hired && !last && <Badge className="bg-gray-100 text-gray-600">Sinov boşlanmagan</Badge>}
        {data.status === "dismissed" && <Badge className="bg-gray-100 text-gray-600">Ketgan</Badge>}
      </div>

      <dl className="grid gap-3 rounded-2xl border border-gray-200 bg-gray-50/60 p-4 sm:grid-cols-4">
        {FIELDS.map(({ key, label, unit }) => (
          <div key={key}>
            <dt className="text-xs text-gray-500">{label}{data.effective[key].value !== null && <span> ({unit})</span>}</dt>
            <dd className="mt-0.5 text-sm font-bold text-gray-900">{fmt(key, data.effective[key].value)}</dd>
            <dd className="text-[11px] text-gray-400">{data.effective[key].source ? SOURCE[data.effective[key].source!] : "HR → Sozlamalar"}</dd>
          </div>
        ))}
      </dl>

      {active && (
        <div className="rounded-2xl border border-gray-200 p-4">
          <div className="flex items-baseline justify-between text-sm"><b className="text-gray-900">Sinov kunlari</b><span className="text-gray-500">{paidDays}/{active.days} kun · {active.startDate} dan</span></div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-600" style={{ width: `${Math.min(100, (paidDays / active.days) * 100)}%` }} /></div>
          {data.progress && (
            <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><dt className="text-xs text-gray-500">Qolgan kun</dt><dd className="text-lg font-bold text-gray-900">{data.progress.daysLeft}</dd></div>
              <div><dt className="text-xs text-gray-500">Demo oylik</dt><dd className="text-lg font-bold text-gray-900">{money(data.progress.demoTotal)}</dd></div>
              <div><dt className="text-xs text-gray-500">Olindi</dt><dd className="text-lg font-bold text-green-700">{money(data.progress.demoPaid)}</dd></div>
              <div><dt className="text-xs text-gray-500">Qoldi</dt><dd className="text-lg font-bold text-amber-700">{money(data.progress.demoLeft)}</dd></div>
            </dl>
          )}
          <p className="mt-2 text-sm text-gray-600">Demo kunlik pul: {money(active.dailyPay)}. Xodim kiriş belgilaganda avtomatik yoziladi va birinçi oyligidan ayriladi.</p>
          {data.progress?.finished && <p className="mt-2 rounded-xl bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-800">Sinov kunlari tugadi: qaror qiling yoki muddatni cho‘zing.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className={primaryButton} disabled={busy} onClick={() => run(() => probationAction(employeeId, "hire"), "Xodim ishga qabul qilinsinmi? Sinov to‘lovlari birinçi oy oyligidan ushlab qolinadi.")}>Ishga qabul qiliş</button>
            <button type="button" className={secondaryButton} disabled={busy} onClick={() => run(() => probationAction(employeeId, "fail"), "Sinovdan o‘tmadi deb belgilansinmi?")}>Yaramadi</button>
            <button type="button" className={secondaryButton} disabled={busy} onClick={() => run(() => probationAction(employeeId, "leave"), "Xodim ketdimi? Olgan kunlik puli o‘zida qoladi, karta yopiladi.")}>Ketdi</button>
          </div>
          {canManage && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-600">Muddatni çöziş:</span>
              {[1, 2, 3].map((n) => (
                <button key={n} type="button" className={secondaryButton} disabled={busy}
                  onClick={() => run(() => extendProbation(employeeId, n), `Sinov muddati ${n} kunga cho‘zilsinmi?`)}>+{n} kun</button>
              ))}
            </div>
          )}
        </div>
      )}

      {active && (
        <ProbationTestPlan key={active.id} employeeId={employeeId} topics={data.topics ?? []} plan={active.testPlan} canEdit={canManage} onSaved={() => { void load(); }} />
      )}

      {canStart && (
        <div className="rounded-2xl border border-gray-200 p-4">
          <p className="text-sm font-semibold text-gray-900">{last ? `${last.round + 1}-sinov davrini boşlaş` : "Sinov muddatini boşlaş"}</p>
          {last && <p className="mt-0.5 text-xs text-gray-500">Qayta urinişlar qoldi: {Math.max(0, retriesLeft)}</p>}
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <label className="text-xs text-gray-500">Kun<input className={`${inputClass} mt-1 w-24`} inputMode="numeric" value={days} placeholder={String(data.effective.probationDays.value ?? "")} onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} /></label>
            <label className="text-xs text-gray-500">Demo kunlik pul (söm)<MoneyInput className={`${inputClass} mt-1 w-36`} value={dailyPay} placeholder={String(data.effective.probationDailyPay.value ?? "")} onChange={(e) => setDailyPay(e.target.value)} /></label>
            <button type="button" className={primaryButton} disabled={busy || retriesLeft <= 0}
              onClick={() => run(() => startProbation(employeeId, { days: days ? Number(days) : undefined, dailyPay: dailyPay ? Number(dailyPay) : undefined }))}>Boşlaş</button>
            {last?.status === "failed" && <button type="button" className={secondaryButton} disabled={busy} onClick={() => run(() => probationAction(employeeId, "leave"), "Xodim ketdimi? Karta yopiladi.")}>Ketdi</button>}
          </div>
          <p className="mt-2 text-xs text-gray-400">Bo‘sh qoldirilsa, sozlamadagi qiymat olinadi.</p>
        </div>
      )}

      {(data.exams.length > 0 || data.pendingExams > 0) && (
        <div>
          <h4 className="mb-2 text-sm font-bold text-gray-800">Oylik fan imtihonlari</h4>
          {data.pendingExams > 0 && <p className="mb-2 rounded-xl bg-amber-50 px-4 py-2 text-sm text-amber-800">Tayinlangan, hali topşirilmagan imtihon: <b>{data.pendingExams}</b></p>}
          <ul className="space-y-1.5">
            {data.exams.map((x) => {
              const percent = x.score !== null && x.maxScore ? Math.round((x.score / x.maxScore) * 100) : null;
              return (
                <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm">
                  <b className="text-gray-900">{x.title}</b>
                  <span className="text-gray-500">{x.subject}</span>
                  {x.needsGrading
                    ? <Badge className="bg-amber-50 text-amber-700">Baholanmoqda</Badge>
                    : <>
                        {percent !== null && <b className="text-gray-900">{percent}%</b>}
                        <span className="text-gray-500">{x.score}/{x.maxScore}</span>
                        {x.level && <Badge className="bg-blue-50 text-blue-700" >{x.level.level} · {x.level.scale}</Badge>}
                      </>}
                  <span className="ml-auto text-xs text-gray-400">{x.submittedAt.slice(0, 10)}</span>
                </li>
              );
            })}
          </ul>
          {active && data.exams[0] && !data.exams[0].needsGrading && data.exams[0].level && (
            <p className="mt-2 text-sm font-semibold text-gray-700">Oxirgi imtihon: {data.exams[0].level.level} · {data.exams[0].level.scale}. Qaror chiqarishda hisobga oling.</p>
          )}
        </div>
      )}

      {data.tests.length > 0 && (
        <div>
          <h4 className="mb-2 text-sm font-bold text-gray-800">Test natijalari</h4>
          <ul className="space-y-1.5">
            {data.tests.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 px-4 py-2 text-sm">
                <b className="text-gray-900">{t.percent}%</b>
                <span className="text-gray-500">{t.correct}/{t.total}</span>
                {t.level && <Badge className="bg-blue-50 text-blue-700">{levelLabel(t.level)}</Badge>}
                <Badge className={t.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}>{t.passed ? "O‘tdi" : "O‘tmadi"}</Badge>
                <span className="text-gray-500">{t.kind === "probation" ? "Yakuniy test" : "Davriy test"}</span>
                <span className="ml-auto text-xs text-gray-400">{t.finishedAt.slice(0, 10)}</span>
              </li>
            ))}
          </ul>
          {active && data.tests[0].kind === "probation" && data.tests[0].passed && <p className="mt-2 text-sm font-semibold text-green-700">Yakuniy testdan o‘tdi: ishga qabul qilişga tayyor.</p>}
        </div>
      )}

      {data.payments.length > 0 && (
        <div>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h4 className="text-sm font-bold text-gray-800">Kunlik to‘lovlar</h4>
            <span className="text-xs text-gray-500">Jami {money(data.totals.earned)}{data.totals.toDeduct > 0 && <> · oyliqdan ushlanadi {money(data.totals.toDeduct)}</>}</span>
          </div>
          <div className="overflow-hidden rounded-2xl border border-gray-200">
            <table className="min-w-full text-sm"><tbody>
              {data.payments.map((p) => (
                <tr key={p.id} className="border-b border-gray-100 last:border-0">
                  <td className="px-4 py-2 text-gray-700">{p.workDate}</td>
                  <td className="px-2 py-2 font-semibold text-gray-900">{money(p.amount)}</td>
                  <td className="px-2 py-2 text-xs text-gray-500">{p.deductedMonth ? `${p.deductedMonth} oyligidan ushlangan` : p.paidAt ? "Berilgan" : "Berilmagan"}</td>
                  <td className="px-4 py-2 text-right">{!p.deductedMonth && canMarkPaid && <button type="button" className="text-xs font-semibold text-green-700 hover:underline" disabled={busy} onClick={() => run(() => markProbationPaid(p.id, !p.paidAt))}>{p.paidAt ? "Bekor qiliş" : "Berildi"}</button>}</td>
                </tr>
              ))}
            </tbody></table>
          </div>
          {hired && data.effective.monthlySalary.value !== null && (
            <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
              Birinçi oy oyligi: {money(data.effective.monthlySalary.value)} − {money(data.totals.toDeduct)} = <b>{money(data.totals.firstMonth.net)}</b>
              {data.totals.firstMonth.shortfall > 0 && <> (yetmagan {money(data.totals.firstMonth.shortfall)} keyingi oyda hisoblanadi)</>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
