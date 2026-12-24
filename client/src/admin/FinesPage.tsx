import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarX2, ClipboardX, Clock, Gavel, GraduationCap, Plane, RotateCcw, Undo2, type LucideIcon } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import {
  cancelFine, getPaySettings, listFines, restoreFine, savePaySettings, type FineKind, type HrFine, type PayField, type PayLayer,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";

const KIND: Record<FineKind, string> = { late: "Kechikiş", leave: "Ortiqça ta’til", exam: "Imtihon", absent: "Ruxsatsiz kelmaslik", course: "Kurs imtihoni" };
const thisMonth = () => new Date().toISOString().slice(0, 7);

type FineInput = { field: PayField; label: string; unit: string; money?: boolean; max?: number };
/** Har jarima turi alohida: o'z qoidasi, maydonlari va saqlash tugmasi. Hammasi hamma xodimga bitta. */
const GROUPS: Array<{ kind: FineKind; title: string; text: string; icon: LucideIcon; inputs: FineInput[] }> = [
  { kind: "late", title: "Kechikiş", icon: Clock, text: "Smenaga kech kelgan xodimdan ushlanadi.",
    inputs: [
      { field: "latePenaltyPerMin", label: "Har daqiqa uçun", unit: "söm", money: true },
      { field: "latePenaltyPerTime", label: "Har kech qolgan kun uçun", unit: "söm", money: true },
    ] },
  { kind: "absent", title: "Ruxsatsiz kelmaslik", icon: CalendarX2, text: "Ta’til so‘ramasdan yoki so‘rovi rad etilgan holda kelmagan har iş kuni uçun. Kunlik oylik baribir ushlanadi, bu undan tashqari.",
    inputs: [{ field: "absentPenaltyPerDay", label: "Har kun uçun", unit: "söm", money: true }] },
  { kind: "leave", title: "Ortiqça ta’til", icon: Plane, text: "Oyiga ruxsat etilgan kundan ortiq olingan har iş kuni uçun. Kasallik hisobga olinmaydi.",
    inputs: [
      { field: "leaveFreeDaysPerMonth", label: "Oyiga ruxsat etilgan kun", unit: "kun", max: 31 },
      { field: "leavePenaltyPerDay", label: "Ortiqça har kun uçun", unit: "söm", money: true },
    ] },
  { kind: "exam", title: "Imtihonda past natija", icon: ClipboardX, text: "Fan imtihoni yoki davriy test natijasi belgilangan foizdan past bölsa, har biri uçun. Maşq hisobga olinmaydi.",
    inputs: [
      { field: "examMinPercent", label: "Eng kam natija", unit: "%", max: 100 },
      { field: "examPenalty", label: "Har past natija uçun", unit: "söm", money: true },
    ] },
  { kind: "course", title: "Kurs imtihonidan ötolmaslik", icon: GraduationCap, text: "Yo‘riqnomadagi asosiy kursning yakuniy imtihonidan ötolmagan yoki belgilangan kuni topşirmagan har holat uçun. Ötiş foizini HR kursda yozadi.",
    inputs: [{ field: "courseExamPenalty", label: "Har holat uçun", unit: "söm", money: true }] },
];

/**
 * Superadmin: xodimlar jarimalari. Hamma xodimga bitta qiymat; oylik hisoblanganda avtomatik ushlanadi.
 * Tarixda kim, qaysi oy, nima uchun, qancha olingani ko'rinadi; nohaq jarima sababi bilan bekor qilinadi.
 */
export default function FinesPage() {
  const [month, setMonth] = useState(thisMonth);
  const [items, setItems] = useState<HrFine[] | null>(null);
  const [error, setError] = useState("");
  const [cancelling, setCancelling] = useState<HrFine | null>(null);

  const load = useCallback(() => {
    listFines(month || undefined).then((r) => { setItems(r); setError(""); }).catch((e: Error) => setError(e.message));
  }, [month]);
  useEffect(load, [load]);

  const total = useMemo(() => (items ?? []).filter((f) => !f.cancelledAt).reduce((s, f) => s + f.amount, 0), [items]);
  const restore = async (f: HrFine) => {
    try { await restoreFine(f.id); load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <div>
      <PageHeader icon={<Gavel size={20} />} title="Jarimalar"
        description="Hamma xodimga bitta qiymat qo‘llanadi. Oylik hisoblanganda avtomatik ushlanadi. Bo‘sh qoldirilgan jarima qo‘llanmaydi." />
      <FineSettings />

      <div className="mb-3 mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">Jarimalar tarixi</h2>
          <p className="mt-0.5 text-sm text-gray-500">Oylik hisoblanganda yoziladi. Nohaq jarimani bekor qilsangiz, oylik qayta hisoblanadi.</p>
        </div>
        <div className="flex items-center gap-2">
          <input type="month" className={`${inputClass} w-44`} value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Oy" />
          <button type="button" className={secondaryButton} onClick={() => setMonth("")}>Hammasi</button>
        </div>
      </div>
      <ErrorNote message={error} />
      {items && items.length > 0 && <p className="mb-2 text-sm text-gray-600">Amaldagi jarimalar jami: <b>{money(total)}</b></p>}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-gray-50 text-left text-xs text-gray-500">
            <tr>
              <th className="px-3 py-2.5 font-medium">Xodim</th><th className="px-3 py-2.5 font-medium">Oy</th>
              <th className="px-3 py-2.5 font-medium">Nima uçun</th><th className="px-3 py-2.5 text-right font-medium">Summa</th>
              <th className="px-3 py-2.5 font-medium">Holat</th><th className="px-3 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {items === null && <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">Yuklanmoqda…</td></tr>}
            {items?.length === 0 && <tr><td colSpan={6} className="px-3 py-8 text-center text-gray-500">Bu davrda jarima yöq. Jarimalar oylik hisoblanganda paydo böladi.</td></tr>}
            {items?.map((f) => (
              <tr key={f.id} className={`border-t border-gray-100 ${f.cancelledAt ? "text-gray-400" : ""}`}>
                <td className="px-3 py-3"><b className={f.cancelledAt ? "font-semibold" : "font-semibold text-gray-900"}>{f.fullName}</b>
                  <span className="block text-xs text-gray-500">{[f.positionName, f.filialName].filter(Boolean).join(" · ")}</span></td>
                <td className="px-3 py-3 whitespace-nowrap">{f.month}</td>
                <td className="px-3 py-3"><span className="font-medium">{KIND[f.kind]}</span><span className="block text-xs text-gray-500">{f.details}</span></td>
                <td className={`px-3 py-3 text-right font-semibold tabular-nums ${f.cancelledAt ? "line-through" : ""}`}>{money(f.amount)}</td>
                <td className="px-3 py-3">
                  {f.cancelledAt
                    ? <><Badge className="bg-gray-100 text-gray-600">Bekor qilingan</Badge><span className="mt-1 block text-xs text-gray-500">{f.cancelReason}{f.cancelledBy ? ` · ${f.cancelledBy}` : ""}</span></>
                    : <Badge className="bg-red-50 text-red-700">Amalda</Badge>}
                </td>
                <td className="px-3 py-3 text-right">
                  {f.payrollStatus !== "draft"
                    ? <span className="text-xs text-gray-400">Oylik tasdiqlangan</span>
                    : f.cancelledAt
                      ? <button type="button" className={secondaryButton} onClick={() => void restore(f)}><RotateCcw size={15} />Qaytariş</button>
                      : <button type="button" className={secondaryButton} onClick={() => setCancelling(f)}><Undo2 size={15} />Nohaq: bekor qiliş</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {cancelling && <CancelDialog fine={cancelling} onClose={() => setCancelling(null)} onDone={() => { setCancelling(null); load(); }} />}
    </div>
  );
}

function CancelDialog({ fine, onClose, onDone }: { fine: HrFine; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    try { await cancelFine(fine.id, reason); onDone(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };
  return (
    <Dialog title="Jarimani bekor qiliş" description={`${fine.fullName} · ${KIND[fine.kind]} · ${money(fine.amount)}`} onClose={onClose}>
      <label className="block text-sm font-medium text-gray-700">Nima uçun nohaq?
        <textarea className={`${inputClass} mt-1 h-24 py-2`} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300}
          placeholder="Masalan: tizim xatosi, xodim kasal bo‘lgan, HR bilan kelişilgan" />
      </label>
      <ErrorNote message={error} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="button" className={primaryButton} disabled={busy || reason.trim().length < 3} onClick={() => void submit()}>{busy ? "Saqlanmoqda…" : "Jarimani bekor qiliş"}</button>
      </div>
    </Dialog>
  );
}

function FineSettings() {
  const [global, setGlobal] = useState<Partial<PayLayer> | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    getPaySettings().then((d) => { setGlobal((d.global ?? {}) as Partial<PayLayer>); setError(""); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (!global) return <div className="mb-6"><ErrorNote message={error} />{!error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}</div>;
  return (
    <div className="mb-2 grid gap-3 lg:grid-cols-2">
      {GROUPS.map((g) => <FineCard key={g.kind} group={g} values={global} onSaved={load} />)}
    </div>
  );
}

function FineCard({ group, values, onSaved }: { group: (typeof GROUPS)[number]; values: Partial<PayLayer>; onSaved: () => void }) {
  const initial = () => Object.fromEntries(group.inputs.map((i) => [i.field, values[i.field] == null ? "" : String(values[i.field])])) as Record<string, string>;
  const [form, setForm] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const dirty = group.inputs.some((i) => form[i.field] !== (values[i.field] == null ? "" : String(values[i.field])));
  // Qo'llanadi: summa kiritilgan va (ta'til/imtihonda) chegarasi ham belgilangan.
  const active = group.inputs.some((i) => i.money && Number(values[i.field] ?? 0) > 0)
    && group.inputs.filter((i) => !i.money).every((i) => values[i.field] != null);
  const Icon = group.icon;
  const save = async () => {
    setBusy(true); setError(""); setMsg("");
    try {
      // Faqat shu kartadagi maydonlar yuboriladi: boshqa jarimalar va sozlamalar o'zgarmaydi.
      const layer = Object.fromEntries(group.inputs.map((i) => [i.field, form[i.field].trim() === "" ? null : Number(form[i.field])])) as PayLayer;
      await savePaySettings("global", null, layer);
      setMsg("Saqlandi"); onSaved();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-gray-100 text-gray-700"><Icon size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-gray-900">{group.title}</h3>
            {active ? <Badge className="bg-red-50 text-red-700">Qo‘llanadi</Badge> : <Badge className="bg-gray-100 text-gray-500">Öçiq</Badge>}
          </div>
          <p className="mt-1 text-sm text-gray-600">{group.text}</p>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {group.inputs.map((i) => (
          <label key={i.field} className="block text-sm font-medium text-gray-700">
            {i.label} <span className="font-normal text-gray-400">({i.unit})</span>
            {i.money
              ? <MoneyInput className={`${inputClass} mt-1`} value={form[i.field]} placeholder="belgilanmagan" onChange={(e) => setForm((c) => ({ ...c, [i.field]: e.target.value }))} />
              : <input type="number" min={0} max={i.max} className={`${inputClass} mt-1`} value={form[i.field]} placeholder="belgilanmagan" onChange={(e) => setForm((c) => ({ ...c, [i.field]: e.target.value }))} />}
          </label>
        ))}
      </div>
      <ErrorNote message={error} />
      <div className="mt-3 flex items-center justify-end gap-3">
        {msg && !dirty && <span className="text-sm text-green-700">{msg}</span>}
        <button type="button" className={primaryButton} disabled={busy || !dirty} onClick={() => void save()}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </section>
  );
}
