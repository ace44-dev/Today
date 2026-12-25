import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Landmark } from "lucide-react";
import { cancelCredit, getMyCredit, requestCredit, STATUS_CLASS, STATUS_LABEL, type CreditLoan, type CreditProfile } from "../services/creditsApi";
import { ErrorNote } from "../admin/studentUi";
import { Badge, inputClass, money, PageHeader, primaryButton, secondaryButton } from "../admin/ui";
import MoneyInput from "./MoneyInput";
import { LoanHistory, LoanProgress, ScoreParts } from "./CreditParts";

/** Birinchi bo'lak (so'm): 1000 ga yuqoriga yaxlitlangan teng bo'lak (serverdagi `installmentPlan` bilan bir xil). */
const firstInstallment = (amount: number, months: number) => Math.ceil(amount / months / 1000) * 1000;

/** "Mening kreditim": xodimning ball, limit va foizsiz kredit so'rovi. */
export default function MyCreditPage() {
  const [data, setData] = useState<{ profile: CreditProfile; loans: CreditLoan[] } | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => { getMyCredit().then((next) => { setData(next); setError(""); }).catch((err) => setError(err instanceof Error ? err.message : "Yuklanmadi.")); }, []);
  useEffect(() => { load(); }, [load]);

  const profile = data?.profile;
  return (
    <div className="space-y-4">
      <PageHeader icon={<Landmark size={22} />} title="Mening kreditim" description="Ishingiz va ko‘rsatkichlaringizga qarab foizsiz kredit. Qaytarish oylikdan avtomatik ushlanadi." />
      <ErrorNote message={error} />
      {!data && !error && <p className="py-10 text-center text-sm text-gray-400">Yuklanmoqda…</p>}

      {profile && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-gray-500">Sizning balingiz</div>
                <div className={`text-4xl font-bold ${profile.score === null ? "text-gray-400" : "text-gray-900"}`}>{profile.score ?? "—"}<small className="text-base font-medium text-gray-400"> / 100</small></div>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-gray-500">Kredit limiti</div>
                <div className={`text-2xl font-bold ${profile.eligible ? "text-green-700" : "text-gray-400"}`}>{profile.eligible ? money(profile.limit) : "—"}</div>
              </div>
            </div>
            {profile.eligible
              ? <p className="mt-3 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">Siz {money(profile.limit)} gacha, {profile.maxMonths} oygacha foizsiz kredit so‘ray olasiz.</p>
              : (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <b>Hozir kredit so‘rab bölmaydi:</b>
                  <ul className="mt-1 list-disc pl-5">{profile.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                </div>
              )}
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-gray-700">Ball nimalardan tashkil topgan</h2>
            <ScoreParts parts={profile.parts} />
          </div>
        </section>
      )}

      {profile?.eligible && <RequestForm profile={profile} onDone={load} />}

      {data && data.loans.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-gray-900">Kreditlarim</h2>
          {data.loans.map((loan) => <LoanCard key={loan.id} loan={loan} onChange={load} />)}
        </section>
      )}
    </div>
  );
}

function RequestForm({ profile, onDone }: { profile: CreditProfile; onDone: () => void }) {
  const [amount, setAmount] = useState(0);
  const [months, setMonths] = useState(3);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const installment = amount > 0 ? firstInstallment(amount, months) : 0;
  const tooBig = installment > profile.basis * profile.maxInstallmentShare;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try { await requestCredit({ amount, months, reason }); setAmount(0); setReason(""); onDone(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Yuborib bölmadi."); }
    finally { setSaving(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5">
      <h2 className="text-base font-bold text-gray-900">Kredit so‘rash</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold text-gray-700">Summa (söm)
          <div className="mt-1"><MoneyInput value={amount} min={0} max={profile.limit} onChange={(event) => setAmount(Number(event.target.value) || 0)} className={inputClass} /></div>
          <small className="font-normal text-gray-500">Eng ko‘pi: {money(profile.limit)}</small>
        </label>
        <label className="text-sm font-semibold text-gray-700">Muddat
          <select value={months} onChange={(event) => setMonths(Number(event.target.value))} className={`${inputClass} mt-1`}>
            {Array.from({ length: profile.maxMonths }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value} oy</option>)}
          </select>
        </label>
      </div>
      {amount > 0 && (
        <p className={`rounded-xl px-4 py-2.5 text-sm ${tooBig ? "bg-red-50 text-red-700" : "bg-gray-50 text-gray-700"}`}>
          Oyiga taxminan <b>{money(installment)}</b> ushlanadi.{tooBig ? " Bu oyligingizning yarmidan ko‘p: muddatni uzaytiring." : ""}
        </p>
      )}
      <label className="block text-sm font-semibold text-gray-700">Sabab (ixtiyoriy)
        <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={2} className={`${inputClass} mt-1 h-auto py-2`} placeholder="Nima uçun kerak" />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving || amount < 10_000 || amount > profile.limit || tooBig} className={primaryButton}>{saving ? "Yuborilmoqda…" : "So‘rov yuborish"}</button>
    </form>
  );
}

function LoanCard({ loan, onChange }: { loan: CreditLoan; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const cancel = async () => { setBusy(true); try { await cancelCredit(loan.id); onChange(); } finally { setBusy(false); } };
  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-lg text-gray-900">{money(loan.amount)} <small className="font-medium text-gray-500">· {loan.months} oy</small></strong>
        <Badge className={STATUS_CLASS[loan.status]}>{STATUS_LABEL[loan.status]}</Badge>
      </div>
      {loan.decisionNote && <p className="mt-1 text-sm text-gray-600">Izoh: {loan.decisionNote}</p>}
      {(loan.status === "active" || loan.status === "paid") && <div className="mt-3"><LoanProgress loan={loan} /></div>}
      <LoanHistory events={loan.events} />
      {loan.status === "pending" && <button type="button" disabled={busy} onClick={cancel} className={`${secondaryButton} mt-3`}>So‘rovni bekor qilish</button>}
    </article>
  );
}
