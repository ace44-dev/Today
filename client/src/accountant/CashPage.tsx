import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowRightLeft, Check, Coins, X } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import DayInput from "../components/DayInput";
import { getUserRole, getAdminUser } from "../services/auth";
import {
  createHandover, decideHandover, getCashOverview, getMyCash, getPayoutRights, setPayoutRight,
  type CashOverview, type Handover, type MyCash, type PayoutRight,
} from "../services/financeControlApi";
import { ErrorNote } from "../admin/studentUi";
import { Badge, ConfirmDialog, PageHeader, inputClass, money, primaryButton, secondaryButton, todayIso } from "../admin/ui";

const ADMIN = ["superadmin", "chief_accountant"];
const STATUS: Record<Handover["status"], { label: string; badge: string }> = {
  pending: { label: "Yo‘lda: qabul qilinmagan", badge: "bg-amber-50 text-amber-700" },
  confirmed: { label: "Qabul qilindi", badge: "bg-green-50 text-green-700" },
  rejected: { label: "Rad etildi (kassaga qaytdi)", badge: "bg-red-50 text-red-700" },
};
const ROLE: Record<string, string> = { accountant: "Moliyaçi", chief_accountant: "Bosh moliyaçi", manager: "Menejer", head_manager: "Bosh menejer", superadmin: "Yoshulli" };
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const fmt = (date: string) => date.split("-").reverse().join(".");

/**
 * Kassa: qo'ldagi naqd pul, uni bosh moliyachiga topshirish (u tasdiqlaydi).
 * Bosh moliyachi va superadmin hamma kassani, yo'ldagi pulni va oylik berish huquqini boshqaradi.
 */
export default function CashPage() {
  const role = getUserRole() ?? "";
  const me = getAdminUser();
  const admin = ADMIN.includes(role);
  const [mine, setMine] = useState<MyCash | null>(null);
  const [overview, setOverview] = useState<CashOverview | null>(null);
  const [error, setError] = useState("");
  const [to, setTo] = useState(todayIso());
  const [from, setFrom] = useState(() => `${todayIso().slice(0, 7)}-01`);

  const load = useCallback(async () => {
    try {
      const [my, all] = await Promise.all([getMyCash(), admin ? getCashOverview(from, to) : Promise.resolve(null)]);
      setMine(my); setOverview(all); setError("");
    } catch (e) { setError((e as Error).message); }
  }, [admin, from, to]);
  useEffect(() => { void load(); }, [load]);

  const toMe = (overview?.handovers ?? mine?.handovers ?? []).filter((h) => h.status === "pending" && (h.toUserId === me?.id || role === "superadmin"));

  return (
    <div>
      <PageHeader icon={<Coins size={20} />} title={role === "superadmin" ? "Kassa nazorati" : "Kassa"}
        description={`Qo‘lingizdagi naqd pul: olingan naqd tölovlar, topshirilgan pul, naqd berilgan oylik va xarajatlar.${mine?.startDate ? ` Hisob ${fmt(mine.startDate)} dan boşlanadi.` : ""}`} />
      <ErrorNote message={error} />
      {mine && role !== "superadmin" && <MyCashCard data={mine} onDone={load} compact={admin} />}
      {toMe.length > 0 && <PendingToMe items={toMe} onDone={load} />}
      {admin && overview && <Overview data={overview} from={from} to={to} setFrom={setFrom} setTo={setTo} />}
      {admin && <PayoutRights />}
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

/** `compact`: hamma kassalar jadvali ham ko'rinadigan rolda (bosh moliyachi) o'z kassasi batafsil emas — jadvalda bor. */
function MyCashCard({ data, onDone, compact = false }: { data: MyCash; onDone: () => Promise<void>; compact?: boolean }) {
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
    <section className="mb-6 mt-4">
      {confirming && (
        <ConfirmDialog title="Pul topshirişni tasdiqlaysizmi?" description="Qabul qiluvçi tasdiqlaguncha pul «yo‘lda» turadi. Rad etsa, kassangizga qaytadi."
          rows={[["Kimga", recipient ? `${recipient.fullName} (${ROLE[recipient.role] ?? recipient.role})` : "—"], ["Summa", money(Number(amount))], ["Qo‘limda qoladi", money(c.balance - Number(amount))], ...(note.trim() ? [["Izoh", note.trim()] as [string, string]] : [])]}
          confirmLabel="Tasdiqlayman, topshirdim" busy={busy} error={error} onBack={() => setConfirming(false)} onConfirm={() => void save()} />
      )}
      <div className={`grid gap-3 ${compact ? "sm:grid-cols-2" : "sm:grid-cols-3 lg:grid-cols-6"}`}>
        <Stat label={compact ? "Mening qo‘limda" : "Qo‘limda bor"} value={c.balance} tone={c.balance < 0 ? "text-red-600" : "text-gray-900"} />
        {!compact && <Stat label="Olingan naqd tölovlar" value={c.cashIn} />}
        {!compact && <Stat label="Topshirilgan (qabul qilingan)" value={c.handedOut} />}
        {!compact && c.received > 0 && <Stat label="Sizga topshirilgan (qabul qildingiz)" value={c.received} />}
        <Stat label={compact ? "Men topşirgan, hali qabul qilinmagan" : "Yo‘lda (hali qabul qilinmagan)"} value={c.inTransit} tone={c.inTransit > 0 ? "text-amber-700" : ""} />
        {!compact && <Stat label="Naqd berilgan oylik va avans" value={c.paidOut} />}
        {!compact && <Stat label="Naqd xarajatlar" value={c.expenses} />}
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

function Overview({ data, from, to, setFrom, setTo }: { data: CashOverview; from: string; to: string; setFrom: (v: string) => void; setTo: (v: string) => void }) {
  const p = data.period;
  return (
    <section className="mb-6">
      <div className="mb-3 rounded-2xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="flex-1 text-base font-bold text-gray-900">Davr böyiça harakat</h2>
          <div className="flex items-center gap-2">
            <DayInput value={from} max={to} onChange={(v) => v && setFrom(v)} className={`${inputClass} w-36`} aria-label="Boşlaniş sanasi" />
            <span className="text-gray-400">—</span>
            <DayInput value={to} min={from} onChange={(v) => v && setTo(v)} className={`${inputClass} w-36`} aria-label="Tugaş sanasi" />
          </div>
        </div>
        {p && (
          <div className="mt-3 grid gap-3 sm:grid-cols-4">
            <Stat label="Kassaga tuşgan naqd" value={p.cashIn} />
            <Stat label="Naqd xarajat" value={p.expenses} />
            <Stat label="Naqd berilgan oylik / avans" value={p.salaries} />
            <Stat label="Topşirilgan (tasdiqlangan)" value={p.handedOver} />
          </div>
        )}
        <p className="mt-2 text-xs text-gray-500">Pastdagi qoldiqlar bugungi holat. Topşiriqlar tarixi şu davr böyiça (yöldagilari doim körinadi).</p>
      </div>
      <h2 className="mb-1 text-base font-bold text-gray-900">Hamma kassalar: bugungi qoldiq</h2>
      <p className="mb-3 text-sm text-gray-600">
        Har xodimning qölida hozir qança naqd pul turgani. <b>Qölida</b> = öquvçidan olgan naqd + boşqa xodimdan qabul qilgan
        − kassaga topşirib tasdiqlangan − topşirib, hali qabul qilinmagan (yölda) − naqd bergan oylik va xarajat.
      </p>
      <div className="mb-3 grid gap-3 sm:grid-cols-2">
        <Stat label="Jami qo‘ldagi naqd" value={data.totals.balance} />
        <Stat label="Yo‘ldagi pul" value={data.totals.inTransit} tone={data.totals.inTransit > 0 ? "text-amber-700" : ""} />
      </div>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="sticky-last w-full min-w-[960px] whitespace-nowrap text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr><th className="px-4 py-2.5">Xodim</th><th className="px-3 py-2.5 text-right" title="Öquvçilardan naqd olgan tölovlari">Olgan naqd</th><th className="px-3 py-2.5 text-right" title="Boşqa xodim topşirgan va u qabul qilgan pul">Qabul qilgan</th>
              <th className="px-3 py-2.5 text-right" title="Boşqa xodimga topşirib, u qabul qilgan pul">Topshirgan</th><th className="px-3 py-2.5 text-right" title="Topşirgan, lekin oluvçi hali «qabul qildim» demagan">Yo‘lda</th><th className="px-3 py-2.5 text-right" title="Kassadan naqd bergan oylik va xarajatlar">Oylik / xarajat</th><th className="px-4 py-2.5 text-right">Qo‘lida</th></tr>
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

