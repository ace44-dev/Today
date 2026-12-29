import { getUserRole } from "../services/auth";
import { useCallback, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import {
  addPayrollAdjustment, approvePayroll, generatePayroll, getPayroll, listPayroll, payPayroll, removePayrollAdjustment,
  type PayrollAdjustment, type PayrollList, type PayrollRow, type PayrollStatus,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";
import { minutesText } from "../lib/duration";
import MoneyInput from "../components/MoneyInput";

const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];
const STATUS: Record<PayrollStatus, { label: string; badge: string }> = {
  draft: { label: "Qoralama", badge: "bg-amber-50 text-amber-700" },
  approved: { label: "Tasdiqlangan", badge: "bg-blue-50 text-blue-700" },
  paid: { label: "To‘langan", badge: "bg-green-50 text-green-700" },
};
const monthTitle = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
const shiftMonth = (month: string, delta: number) => {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const nowMonth = () => new Date().toISOString().slice(0, 7);

/** HR: oylik hisob. Tabeldan hisoblanadi, qoralamaga mukofot yoki jarima qo'shiladi, keyin tasdiqlanadi va to'langan deb belgilanadi. */
export default function HrPayrollPage() {
  const [month, setMonth] = useState(nowMonth());
  const [data, setData] = useState<PayrollList | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState<PayrollRow | null>(null);
  // Oylikni faqat superadmin hisoblaydi, tuzatadi va tasdiqlaydi; to'landi deb moliyachi ham belgilaydi. HR faqat ko'radi.
  const role = getUserRole();
  const canManage = role === "superadmin";
  const canPay = canManage || role === "accountant";

  const load = useCallback(async () => {
    try { setData(await listPayroll(month)); setError(""); } catch (err) { setError((err as Error).message); }
  }, [month]);
  useEffect(() => { void load(); }, [load]);

  const calculate = async () => {
    setBusy(true); setNote("");
    try {
      const r = await generatePayroll(month);
      setNote(r.skipped ? `${r.calculated} ta hisoblandi, ${r.skipped} tasi tasdiqlangani uçun o‘tkazib yuborildi.` : `${r.calculated} ta xodim hisoblandi.`);
      await load();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const act = async (job: () => Promise<unknown>) => {
    try { await job(); await load(); } catch (err) { setError((err as Error).message); }
  };

  const items = data?.items ?? [];
  return (
    <div>
      <PageHeader icon={<Wallet size={20} />} title="Oylik" description={canManage ? "Davomat va ta‘tillar asosida oylik hisoblanadi. Qoralamani tekşirib tasdiqlang." : "Davomat va ta‘tillar asosida hisoblangan oylik."}
        actions={canManage ? <button type="button" className={primaryButton} disabled={busy} onClick={() => void calculate()}>{busy ? "Hisoblanmoqda…" : "Hisoblaş"}</button> : <span className="text-sm text-gray-500">Faqat körish: oylikni Yoshulli hisoblaydi va tasdiqlaydi.</span>} />
      <ErrorNote message={error} />
      <div className="mb-4 mt-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1">
          <button type="button" aria-label="Oldingi oy" className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-50" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={16} /></button>
          <span className="min-w-32 text-center text-sm font-semibold text-gray-900">{monthTitle(month)}</span>
          <button type="button" aria-label="Keyingi oy" className="rounded-lg p-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-40" disabled={month >= nowMonth()} onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={16} /></button>
        </div>
        {note && <span className="text-sm text-gray-600">{note}</span>}
      </div>

      {data && items.length > 0 && (
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          {[["Jami oylik", data.totals.base], ["Ushlab qolingan", data.totals.deductions], ["To‘lanadi", data.totals.net]].map(([label, value]) => (
            <div key={label as string} className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
              <p className="text-xs font-semibold text-gray-500">{label}</p>
              <p className="mt-1 text-xl font-bold text-gray-900">{money(value as number)}</p>
            </div>
          ))}
        </div>
      )}

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">
          {monthTitle(month)} uçun hisob yöq. «Hisoblaş» tugmasi faol xodimlarning oyligini davomatdan hisoblaydi.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Xodim</th>
                <th className="px-3 py-3 text-right font-semibold">Oylik</th>
                <th className="px-3 py-3 text-right font-semibold">Kunlar</th>
                <th className="px-3 py-3 text-right font-semibold">Ushlab qolindi</th>
                <th className="px-3 py-3 text-right font-semibold">To‘lanadi</th>
                <th className="px-3 py-3 font-semibold">Holat</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="cursor-pointer border-b border-gray-50 last:border-0 hover:bg-gray-50" onClick={() => setOpen(r)}>
                  <td className="px-4 py-3">
                    <span className="block font-semibold text-gray-900">{r.fullName}</span>
                    <span className="block text-xs text-gray-500">{[r.positionName, r.filialName].filter(Boolean).join(" · ")}</span>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{money(r.base)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{r.presentDays}/{r.plannedDays}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{money(r.absentDeduction + r.unpaidDeduction + r.lateDeduction + (r.leaveFine ?? 0) + (r.examFine ?? 0) + (r.courseFine ?? 0) + (r.absentFine ?? 0) + (r.earlyFine ?? 0) + (r.breakFine ?? 0) + (r.noCheckoutFine ?? 0) + (r.permitFine ?? 0) + r.probationDeduction)}</td>
                  <td className="px-3 py-3 text-right font-semibold tabular-nums">{money(r.net)}</td>
                  <td className="px-3 py-3"><Badge className={STATUS[r.status].badge}>{STATUS[r.status].label}</Badge></td>
                  <td className="px-3 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                    {canManage && r.status === "draft" && <button type="button" className={secondaryButton} onClick={() => void act(() => approvePayroll(r.id))}>Tasdiqlaş</button>}
                    {canPay && r.status === "approved" && <button type="button" className={secondaryButton} onClick={() => void act(() => payPayroll(r.id))}>To‘landi</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <PayrollDialog row={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}

function PayrollDialog({ row, onClose, onChanged }: { row: PayrollRow; onClose: () => void; onChanged: () => Promise<void> }) {
  const [adjustments, setAdjustments] = useState<PayrollAdjustment[]>([]);
  const [kind, setKind] = useState<"bonus" | "deduction">("bonus");
  const [amount, setAmount] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // Mukofot va jarimani Yoshulli va bosh moliyachi qöşadi; HR va moliyachi faqat köradi.
  const locked = row.status !== "draft" || !(["superadmin", "chief_accountant"] as string[]).includes(getUserRole() ?? "");

  useEffect(() => { getPayroll(row.id).then((r) => setAdjustments(r.adjustments)).catch((err: Error) => setError(err.message)); }, [row.id]);

  const add = async () => {
    setBusy(true); setError("");
    try {
      const r = await addPayrollAdjustment(row.id, { kind, amount: Number(amount.replace(/\D/g, "")), note: text.trim() });
      setAdjustments(r.adjustments); setAmount(""); setText(""); await onChanged();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const remove = async (id: number) => {
    try { const r = await removePayrollAdjustment(row.id, id); setAdjustments(r.adjustments); await onChanged(); } catch (err) { setError((err as Error).message); }
  };

  const lines: Array<[string, string, boolean?]> = [
    ["Oylik", row.baseFull && row.baseFull > row.base ? `${money(row.base)} (töliq ${money(row.baseFull)}, oy örtasidan boşlagan)` : money(row.base)],
    [`Kelmagan ${row.absentDays} kun × ${money(row.dayRate)}`, `− ${money(row.absentDeduction)}`],
    ...(row.unpaidLeaveDays ? [[`Haqsiz ta‘til ${row.unpaidLeaveDays} kun`, `− ${money(row.unpaidDeduction)}`] as [string, string]] : []),
    ...(row.lateDeduction ? [[`Kechikiş jarimasi: ${minutesText(row.lateMin)}${row.lateTimes ? `, ${row.lateTimes} marta` : ""}`, `− ${money(row.lateDeduction)}`] as [string, string]] : []),
    ...(row.leaveFine ? [[`Ortiqça ta‘til jarimasi: ${row.leaveExtraDays} kun`, `− ${money(row.leaveFine)}`] as [string, string]] : []),
    ...(row.examFine ? [[`Imtihon jarimasi: ${row.examFails} ta past natija`, `− ${money(row.examFine)}`] as [string, string]] : []),
    ...(row.courseFine ? [[`Yo‘riqnoma imtihoni jarimasi: ${row.courseFails} ta`, `− ${money(row.courseFine)}`] as [string, string]] : []),
    ...(row.absentFine ? [[`Ruxsatsiz kelmagani uçun jarima: ${row.absentDays} kun`, `− ${money(row.absentFine)}`] as [string, string]] : []),
    ...(row.earlyFine ? [[`Ruxsatsiz erta ketiş: ${minutesText(row.earlyMin ?? 0)}`, `− ${money(row.earlyFine)}`] as [string, string]] : []),
    ...(row.breakFine ? [[`Tanaffusdan kech qaytiş: ${minutesText(row.breakLateMin ?? 0)}`, `− ${money(row.breakFine)}`] as [string, string]] : []),
    ...(row.noCheckoutFine ? [[`Chiqiş belgilanmagan: ${row.noCheckoutDays} kun`, `− ${money(row.noCheckoutFine)}`] as [string, string]] : []),
    ...(row.permitFine ? [[`Ruxsat bilan: ${minutesText(row.permitMin ?? 0)}${row.permitDays ? `, ${row.permitDays} kun` : ""}`, `− ${money(row.permitFine)}`] as [string, string]] : []),
    ...(row.attendanceBonus ? [[`Davomat KPI (${row.attendancePct ?? 0} %)`, `+ ${money(row.attendanceBonus)}`] as [string, string]] : []),
    ...(row.probationDeduction ? [["Sinov muddatida olingan pul", `− ${money(row.probationDeduction)}`] as [string, string]] : []),
    ...(row.adjustmentsTotal ? [["Mukofot va jarimalar", `${row.adjustmentsTotal > 0 ? "+" : "−"} ${money(Math.abs(row.adjustmentsTotal))}`] as [string, string]] : []),
    ["To‘lanadi", money(row.net), true],
  ];

  return (
    <Dialog title={row.fullName} description={`${row.presentDays}/${row.plannedDays} kun ishladi${row.paidLeaveDays ? ` · ${row.paidLeaveDays} kun ta‘tilda` : ""}${row.lateMin ? ` · ${row.lateMin} daq kech qoldi` : ""}`} onClose={onClose}>
      <ErrorNote message={error} />
      <dl className="mb-5 space-y-2 text-sm">
        {lines.map(([label, value, strong]) => (
          <div key={label} className={`flex justify-between gap-4 ${strong ? "border-t border-gray-100 pt-2 font-bold text-gray-900" : "text-gray-700"}`}>
            <dt>{label}</dt><dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <h4 className="mb-2 text-sm font-bold text-gray-900">Mukofot va jarimalar</h4>
      {adjustments.length === 0 && <p className="mb-3 text-sm text-gray-500">Qöşimça yozuv yöq.</p>}
      <ul className="mb-3 space-y-1.5">
        {adjustments.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl bg-gray-50 px-3 py-2 text-sm">
            <span>{a.note}</span>
            <span className="flex items-center gap-3 tabular-nums">
              <b className={a.kind === "bonus" ? "text-green-700" : "text-red-700"}>{a.kind === "bonus" ? "+" : "−"} {money(a.amount)}</b>
              {!locked && <button type="button" className="text-xs text-gray-500 hover:text-red-600" onClick={() => void remove(a.id)}>Öçiriş</button>}
            </span>
          </li>
        ))}
      </ul>
      {!locked && (
        <div className="grid grid-cols-2 gap-2">
          <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as "bonus" | "deduction")} aria-label="Tur">
            <option value="bonus">Mukofot</option><option value="deduction">Jarima</option>
          </select>
          <input className={`${inputClass} col-span-2`} placeholder="Izoh (masalan: oy mukofoti)" value={text} onChange={(e) => setText(e.target.value)} aria-label="Izoh" />
          <MoneyInput className={inputClass} placeholder="Summa, söm" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Summa" />
          <button type="button" className={`${primaryButton} col-span-2`} disabled={busy || !text.trim() || !amount} onClick={() => void add()}>Qöşiş</button>
        </div>
      )}
      {locked && <p className="text-sm text-gray-500">{row.status !== "draft" ? "Tasdiqlangan hisobni o‘zgartirib bö‘lmaydi." : "Mukofot va jarimani faqat Yoshulli qöşadi."}</p>}
    </Dialog>
  );
}
