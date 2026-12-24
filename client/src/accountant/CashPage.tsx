import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRightLeft, Check, Coins, UserRoundCheck, X } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import { getUserRole, getAdminUser } from "../services/auth";
import {
  cancelCover, createCover, createHandover, decideHandover, getCashOverview, getMyCash, getPayoutRights, listCovers, setPayoutRight,
  type CashOverview, type Colleague, type Cover, type Handover, type MyCash, type PayoutRight,
} from "../services/financeControlApi";
import { ErrorNote } from "../admin/studentUi";
import { Badge, ConfirmDialog, PageHeader, inputClass, money, primaryButton, secondaryButton, todayIso } from "../admin/ui";

const ADMIN = ["superadmin", "chief_accountant"];
const STATUS: Record<Handover["status"], { label: string; badge: string }> = {
  pending: { label: "Yo‘lda: qabul qilinmagan", badge: "bg-amber-50 text-amber-700" },
  confirmed: { label: "Qabul qilindi", badge: "bg-green-50 text-green-700" },
  rejected: { label: "Rad etildi (kassaga qaytdi)", badge: "bg-red-50 text-red-700" },
};
const ROLE: Record<string, string> = { accountant: "Moliyaçi", chief_accountant: "Bosh moliyaçi", manager: "Menejer", head_manager: "Bosh menejer", superadmin: "Superadmin" };
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const fmt = (date: string) => date.split("-").reverse().join(".");

/**
 * Kassa: qo'ldagi naqd pul, uni bosh moliyachiga topshirish (u tasdiqlaydi) va hamkasb o'rniga ishlash.
 * Bosh moliyachi va superadmin hamma kassani, yo'ldagi pulni va oylik berish huquqini boshqaradi.
 */
export default function CashPage() {
  const role = getUserRole() ?? "";
  const me = getAdminUser();
  const admin = ADMIN.includes(role);
  const [mine, setMine] = useState<MyCash | null>(null);
  const [overview, setOverview] = useState<CashOverview | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [my, all] = await Promise.all([getMyCash(), admin ? getCashOverview() : Promise.resolve(null)]);
      setMine(my); setOverview(all); setError("");
    } catch (e) { setError((e as Error).message); }
  }, [admin]);
  useEffect(() => { void load(); }, [load]);

  const toMe = (overview?.handovers ?? mine?.handovers ?? []).filter((h) => h.status === "pending" && (h.toUserId === me?.id || role === "superadmin"));

  return (
    <div>
      <PageHeader icon={<Coins size={20} />} title="Kassa"
        description={`Qo‘lingizdagi naqd pul: olingan naqd tölovlar, topshirilgan pul, naqd berilgan oylik va xarajatlar.${mine?.startDate ? ` Hisob ${fmt(mine.startDate)} dan boşlanadi.` : ""}`} />
      <ErrorNote message={error} />
      {mine && role !== "superadmin" && <MyCashCard data={mine} onDone={load} />}
      {toMe.length > 0 && <PendingToMe items={toMe} onDone={load} />}
      {admin && overview && <Overview data={overview} />}
      {admin && <PayoutRights />}
      <Covers />
      {mine && !admin && <HandoverHistory items={mine.handovers} />}
    </div>
  );
}

function Stat({ label, value, tone = "" }: { label: string; value: number; tone?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 text-lg font-bold tabular-nums ${tone}`}>{money(value)}</div>
    </div>
  );
}

function MyCashCard({ data, onDone }: { data: MyCash; onDone: () => Promise<void> }) {
  const c = data.cash;
  const [to, setTo] = useState(String(data.recipients[0]?.id ?? ""));
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  /** Pul topshirish avval tasdiqlanadi; so'rov faqat "Tasdiqlayman" bosilganda yuboriladi. */
  const submit = (event: FormEvent) => { event.preventDefault(); setError(""); setConfirming(true); };
  const save = async () => {
    setBusy(true); setError("");
    try {
      await createHandover({ toUserId: Number(to), amount: Number(amount), note: note.trim() || undefined });
      setAmount(""); setNote(""); setConfirming(false); await onDone();
    } catch (e) { setError((e as Error).message); setConfirming(false); } finally { setBusy(false); }
  };
  const recipient = data.recipients.find((r) => String(r.id) === to);
  return (
    <section className="mb-6">
      {confirming && (
        <ConfirmDialog title="Pul topshirişni tasdiqlaysizmi?" description="Qabul qiluvçi tasdiqlaguncha pul «yo‘lda» turadi. Rad etsa, kassangizga qaytadi."
          rows={[["Kimga", recipient ? `${recipient.fullName} (${ROLE[recipient.role] ?? recipient.role})` : "—"], ["Summa", money(Number(amount))], ["Qo‘limda qoladi", money(c.balance - Number(amount))], ...(note.trim() ? [["Izoh", note.trim()] as [string, string]] : [])]}
          confirmLabel="Tasdiqlayman, topshirdim" busy={busy} error={error} onBack={() => setConfirming(false)} onConfirm={() => void save()} />
      )}
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Qo‘limda bor" value={c.balance} tone={c.balance < 0 ? "text-red-600" : "text-gray-900"} />
        <Stat label="Olingan naqd tölovlar" value={c.cashIn} />
        <Stat label="Topshirilgan (qabul qilingan)" value={c.handedOut} />
        {c.received > 0 && <Stat label="Sizga topshirilgan (qabul qildingiz)" value={c.received} />}
        <Stat label="Yo‘lda (hali qabul qilinmagan)" value={c.inTransit} tone={c.inTransit > 0 ? "text-amber-700" : ""} />
        <Stat label="Naqd berilgan oylik va avans" value={c.paidOut} />
        <Stat label="Naqd xarajatlar" value={c.expenses} />
      </div>
      {data.coveringNow > 0 && <p className="mt-3 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-800">Bugun hamkasbingiz o‘rniga işlayapsiz: uning guruhlari ham sizda körinadi.</p>}
      {data.recipients.length > 0 && (
        <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4">
          <label className="min-w-[200px] flex-1 text-sm font-semibold text-gray-700">Kimga topshirasiz
            <select className={`${inputClass} mt-1`} value={to} onChange={(e) => setTo(e.target.value)}>
              {data.recipients.map((r) => <option key={r.id} value={r.id}>{r.fullName} ({ROLE[r.role] ?? r.role})</option>)}
            </select>
          </label>
          <label className="w-52 text-sm font-semibold text-gray-700">Summa
            <MoneyInput min={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} mt-1`} required />
          </label>
          <label className="min-w-[200px] flex-1 text-sm font-semibold text-gray-700">Izoh (ixtiyoriy)
            <input className={`${inputClass} mt-1`} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: 24-dekabr kassasi" />
          </label>
          <button type="submit" className={primaryButton} disabled={busy || !amount || !to || c.balance <= 0}><ArrowRightLeft size={16} />Pulni topshirdim</button>
          <p className="w-full text-xs text-gray-500">Qabul qiluvçi tasdiqlaguncha pul «yo‘lda» turadi. Rad etsa, kassangizga qaytadi.</p>
          <ErrorNote message={error} />
        </form>
      )}
    </section>
  );
}

function PendingToMe({ items, onDone }: { items: Handover[]; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const decide = async (id: number, decision: "confirmed" | "rejected") => {
    setBusy(id); setError("");
    try { await decideHandover(id, decision); await onDone(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-base font-bold text-gray-900">Sizga topshirilgan pul: tasdiqlang</h2>
      <ErrorNote message={error} />
      <ul className="space-y-2">
        {items.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/40 px-4 py-3">
            <span className="min-w-0 flex-1">
              <b className="text-gray-900">{money(h.amount)}</b>
              <span className="block text-sm text-gray-600">{h.fromName} ({ROLE[h.fromRole] ?? h.fromRole}){h.filialName ? ` · ${h.filialName}` : ""} · {when(h.createdAt)}{h.note ? ` · «${h.note}»` : ""}</span>
            </span>
            <button type="button" className={primaryButton} disabled={busy === h.id} onClick={() => void decide(h.id, "confirmed")}><Check size={15} />Pulni oldim</button>
            <button type="button" className={secondaryButton} disabled={busy === h.id} onClick={() => void decide(h.id, "rejected")}><X size={15} />Olmadim</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Overview({ data }: { data: CashOverview }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 text-base font-bold text-gray-900">Hamma kassalar</h2>
      <div className="mb-3 grid gap-3 sm:grid-cols-4">
        <Stat label="Jami qo‘ldagi naqd" value={data.totals.balance} />
        <Stat label="Yo‘ldagi pul" value={data.totals.inTransit} tone={data.totals.inTransit > 0 ? "text-amber-700" : ""} />
        <Stat label="Olingan naqd tölovlar" value={data.totals.cashIn} />
        <Stat label="Naqd berilgan oylik" value={data.totals.paidOut} />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[960px] whitespace-nowrap text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th className="px-4 py-2.5">Xodim</th><th className="px-3 py-2.5 text-right">Olgan naqd</th><th className="px-3 py-2.5 text-right">Qabul qilgan</th>
              <th className="px-3 py-2.5 text-right">Topshirgan</th><th className="px-3 py-2.5 text-right">Yo‘lda</th><th className="px-3 py-2.5 text-right">Oylik / xarajat</th><th className="px-4 py-2.5 text-right">Qo‘lida</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data.people.map((p) => (
              <tr key={p.userId}>
                <td className="px-4 py-2.5"><b className="text-gray-900">{p.fullName}</b><span className="block text-xs text-gray-500">{ROLE[p.role] ?? p.role}{p.filialName ? ` · ${p.filialName}` : ""}</span></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(p.cashIn)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(p.received)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(p.handedOut)}</td>
                <td className={`px-3 py-2.5 text-right tabular-nums ${p.inTransit > 0 ? "font-semibold text-amber-700" : ""}`}>{money(p.inTransit)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{money(p.paidOut + p.expenses)}</td>
                <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${p.balance < 0 ? "text-red-600" : ""}`}>{money(p.balance)}</td>
              </tr>
            ))}
            {data.people.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-500">Hali naqd pul harakati yöq.</td></tr>}
          </tbody>
        </table>
      </div>
      <HandoverHistory items={data.handovers} title="Topshiriqlar tarixi" />
    </section>
  );
}

function HandoverHistory({ items, title = "Topshiriqlarim" }: { items: Handover[]; title?: string }) {
  if (!items.length) return null;
  return (
    <section className="mt-4">
      <h2 className="mb-2 text-base font-bold text-gray-900">{title}</h2>
      <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
        {items.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
            <b className="w-36 tabular-nums text-gray-900">{money(h.amount)}</b>
            <span className="min-w-0 flex-1 text-gray-600">{h.fromName} → {h.toName} · {when(h.createdAt)}{h.note ? ` · «${h.note}»` : ""}{h.decidedByName && h.status !== "pending" ? ` · ${h.decidedByName}` : ""}</span>
            <Badge className={STATUS[h.status].badge}>{STATUS[h.status].label}</Badge>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PayoutRights() {
  const [items, setItems] = useState<PayoutRight[]>([]);
  const [error, setError] = useState("");
  const load = useCallback(() => { getPayoutRights().then(setItems).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);
  const toggle = async (p: PayoutRight) => {
    try { await setPayoutRight(p.id, !p.canPay); load(); } catch (e) { setError((e as Error).message); }
  };
  if (!items.length && !error) return null;
  return (
    <section className="mb-6">
      <h2 className="text-base font-bold text-gray-900">Oylik va avans beriş huquqi</h2>
      <p className="mb-2 text-sm text-gray-500">Har filialda faqat bitta moliyaçi oylik va avans bera oladi. Boşqasiga yoqsangiz, oldingisida öçadi.</p>
      <ErrorNote message={error} />
      <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
            <span className="min-w-0 flex-1"><b className="text-gray-900">{p.fullName}</b> <span className="text-gray-500">· {p.filialName ?? "—"}</span></span>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-gray-700">
              <input type="checkbox" checked={p.canPay} onChange={() => void toggle(p)} className="h-4 w-4 accent-green-600" />
              {p.canPay ? "Bera oladi" : "Bera olmaydi"}
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Covers() {
  const role = getUserRole() ?? "";
  const lead = ["superadmin", "chief_accountant", "head_manager"].includes(role);
  const [items, setItems] = useState<Cover[]>([]);
  const [colleagues, setColleagues] = useState<Colleague[]>([]);
  const [absent, setAbsent] = useState("");
  const [cover, setCover] = useState("");
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    listCovers().then((d) => { setItems(d.items); setColleagues(d.colleagues); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  const absentPerson = colleagues.find((c) => String(c.id) === absent);
  const coverOptions = colleagues.filter((c) => absentPerson && c.id !== absentPerson.id && c.role === absentPerson.role && c.filialId === absentPerson.filialId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      await createCover({ absentUserId: Number(absent), coverUserId: lead ? Number(cover) : undefined, dateFrom: from, dateTo: to, reason: reason.trim() || undefined });
      setAbsent(""); setCover(""); setReason(""); load();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const cancel = async (id: number) => { try { await cancelCover(id); load(); } catch (e) { setError((e as Error).message); } };
  return (
    <section className="mb-6">
      <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><UserRoundCheck size={18} />Hamkasb o‘rniga işlaş</h2>
      <p className="mb-2 text-sm text-gray-500">Hamkasbingiz kasal yoki yöq bölsa, belgilangan kunlarda uning guruhlari va öquvçilari sizda ham körinadi. Uning öquvçisidan olgan tölovingiz uçun KPI sizga yoziladi.</p>
      <form onSubmit={submit} className="flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-white p-4">
        <label className="min-w-[200px] flex-1 text-sm font-semibold text-gray-700">Kim yöq
          <select className={`${inputClass} mt-1`} value={absent} onChange={(e) => { setAbsent(e.target.value); setCover(""); }} required>
            <option value="">Tanlang</option>
            {colleagues.map((c) => <option key={c.id} value={c.id}>{c.fullName} ({ROLE[c.role] ?? c.role}{c.filialName ? `, ${c.filialName}` : ""})</option>)}
          </select>
        </label>
        {lead && (
          <label className="min-w-[200px] flex-1 text-sm font-semibold text-gray-700">Kim o‘rniga işlaydi
            <select className={`${inputClass} mt-1`} value={cover} onChange={(e) => setCover(e.target.value)} required disabled={!absentPerson}>
              <option value="">Tanlang</option>
              {coverOptions.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
            </select>
          </label>
        )}
        <label className="w-40 text-sm font-semibold text-gray-700">Dan<input type="date" className={`${inputClass} mt-1`} value={from} min={todayIso()} onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} /></label>
        <label className="w-40 text-sm font-semibold text-gray-700">Gaça<input type="date" className={`${inputClass} mt-1`} value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="min-w-[180px] flex-1 text-sm font-semibold text-gray-700">Sabab<input className={`${inputClass} mt-1`} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Masalan: kasal" /></label>
        <button type="submit" className={primaryButton} disabled={busy || !absent || (lead && !cover)}>{lead ? "Belgilaş" : "O‘rniga işlayman"}</button>
        <ErrorNote message={error} />
      </form>
      {items.length > 0 && (
        <ul className="mt-3 divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {items.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0 flex-1"><b className="text-gray-900">{c.coverName}</b> → {c.absentName} o‘rniga · {fmt(c.dateFrom)}–{fmt(c.dateTo)}{c.reason ? ` · «${c.reason}»` : ""}</span>
              <Badge className={c.active ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}>{c.active ? "Hozir amalda" : "Kutilmoqda"}</Badge>
              <button type="button" className="text-sm font-semibold text-gray-500 hover:text-red-600" onClick={() => void cancel(c.id)}>Bekor qiliş</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
