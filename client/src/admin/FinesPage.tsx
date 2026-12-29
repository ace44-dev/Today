import { useCallback, useEffect, useMemo, useState } from "react";
import MonthSwitch from "./MonthSwitch";
import { currentMonth } from "./monthPeriod";
import { MonitorPlay, CalendarCheck, ClipboardList, ListChecks, CalendarX2, ClipboardX, Clock, Coffee, DoorOpen, Gavel, LogOut, Plane, RotateCcw, Undo2, type LucideIcon } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import {
  cancelFine, getPaySettings, listFines, restoreFine, savePaySettings, type FineKind, type HrFine, type PayField, type PayLayer,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";

const KIND: Record<FineKind, string> = { late: "Kechikiş", leave: "Ortiqça ta’til", exam: "Oylik fan imtihoni", absent: "Ruxsatsiz kelmaslik", course: "Yo‘riqnoma imtihoni",
  early: "Erta ketiş", break: "Tanaffusdan kech qaytiş", no_checkout: "Çiqiş belgilanmagan", permit: "Ruxsat bilan kelmaslik", lesson: "Darsga keçikiş yoki taşqarida tugatiş", weekly_review: "Haftalik sörovnoma", task: "Vazifa muddatida bajarilmadi" };
const thisMonth = () => new Date().toISOString().slice(0, 7);

type FineInput = { field: PayField; label: string; unit: string; money?: boolean; max?: number; optional?: boolean; hint?: string };
const n = (v: string | undefined) => (v && v.trim() ? Number(v) : 0);
const som = (v: number) => `${v.toLocaleString("ru-RU").replace(/\u00a0/g, " ")} söm`;
/** Har jarima turi alohida: o'z qoidasi, maydonlari va saqlash tugmasi. Hammasi hamma xodimga bitta. */
type FineGroup = { kind: FineKind; title: string; text: string; icon: LucideIcon; inputs: FineInput[]; example?: (f: Record<string, string>) => string | null };
const GROUPS: FineGroup[] = [
  { kind: "late", title: "Işga kech keliş", icon: Clock,
    text: "Smena boşlanişidan keyin kelgan har kun alohida hisoblanadi. Çegaragaça har kech qolgan daqiqa uçun jarima, çegaraga yetsa yoki oşsa şu kun uçun daqiqalar emas, bitta katta jarima olinadi.",
    inputs: [
      { field: "latePenaltyPerMin", label: "Har kech qolgan daqiqa uçun", unit: "söm", money: true },
      { field: "lateBigAfterMin", label: "Necha daqiqa kech qolsa katta jarima", unit: "daqiqa", max: 1440, optional: true, hint: "Masalan 60: bir soat va undan köp kech qolgan kun daqiqalab emas, bitta katta jarima bilan hisoblanadi." },
      { field: "lateBigPenalty", label: "Katta jarima summasi (şu kun uçun)", unit: "söm", money: true, hint: "Yuqoridagi daqiqaga yetgan kun uçun, daqiqalik jarima öriniga olinadi." },
      { field: "latePenaltyPerTime", label: "Har kech qolgan kun uçun qöşimça", unit: "söm", money: true, hint: "Daqiqaga qaramay, har kech qolgan kun uçun. Kerak bölmasa böş qoldiring." },
    ],
    example: (f) => {
      const perMin = n(f.latePenaltyPerMin), after = n(f.lateBigAfterMin), big = n(f.lateBigPenalty), perDay = n(f.latePenaltyPerTime);
      if (!perMin && !big && !perDay) return null;
      const day = (m: number) => (after && m >= after ? big : m * perMin) + perDay;
      return `Misol: 20 daqiqa kech qolsa ${som(day(20))}${after ? `, ${after + 10} daqiqa kech qolsa ${som(day(after + 10))}` : ""}.`;
    } },
  { kind: "absent", title: "Ruxsatsiz kelmaslik", icon: CalendarX2, text: "Ta’til so‘ramasdan yoki so‘rovi rad etilgan holda kelmagan har iş kuni uçun. Kunlik oylik baribir ushlanadi, bu undan tashqari.",
    inputs: [{ field: "absentPenaltyPerDay", label: "Har kun uçun", unit: "söm", money: true }] },
  { kind: "leave", title: "Ortiqça ta’til", icon: Plane, text: "Oyiga ruxsat etilgan kundan ortiq olingan har iş kuni uçun. Kasallik hisobga olinmaydi.",
    inputs: [
      { field: "leaveFreeDaysPerMonth", label: "Oyiga ruxsat etilgan kun", unit: "kun", max: 31 },
      { field: "leavePenaltyPerDay", label: "Ortiqça har kun uçun", unit: "söm", money: true },
    ],
    example: (f) => (n(f.leavePenaltyPerDay) ? `Misol: oyiga ${n(f.leaveFreeDaysPerMonth)} kun ruxsat, xodim ${n(f.leaveFreeDaysPerMonth) + 2} kun olsa ${som(2 * n(f.leavePenaltyPerDay))}.` : null) },
  { kind: "exam", title: "Oylik fan imtihonida past natija", icon: ClipboardX, text: "Oylik fan imtihoni yoki davriy test natijasi belgilangan foizdan past bölsa, har biri uçun. Maşq hisobga olinmaydi.",
    inputs: [
      { field: "examMinPercent", label: "Eng kam natija", unit: "%", max: 100 },
      { field: "examPenalty", label: "Har past natija uçun", unit: "söm", money: true },
    ],
    example: (f) => (n(f.examPenalty) && f.examMinPercent ? `Misol: ${n(f.examMinPercent)} % dan past, masalan ${Math.max(0, n(f.examMinPercent) - 10)} % olsa ${som(n(f.examPenalty))}.` : null) },
  { kind: "course", title: "Yo‘riqnoma imtihonidan ötolmaslik", icon: ClipboardX,
    text: "HR yo‘riqnoma darslaridan imtihon belgilaydi. Onlayn ham, markazda ham: ötiş foizidan past natija olsa yoki belgilangan vaqtda kirmasa, har imtihon uçun. Yo‘riqnomani öqiş va dars testlari jarimasiz.",
    inputs: [{ field: "courseExamPenalty", label: "Har ötolmagan yoki kirmagan imtihon uçun", unit: "söm", money: true }],
    example: (f) => (n(f.courseExamPenalty) ? `Misol: oyda 1 marta ötolmasa va 1 marta kirmasa ${som(2 * n(f.courseExamPenalty))}.` : null) },
  { kind: "early", title: "Ruxsatsiz erta ketiş", icon: LogOut,
    text: "Smena tugaşidan oldin ruxsat sörmasdan ketgan har daqiqa uçun. Tanaffus vaqti hisoblanmaydi: 8:00 da kelib 10:00 da ketsa, qolgan iş vaqti tanaffussiz sanaladi.",
    inputs: [{ field: "earlyPenaltyPerMin", label: "Har daqiqa uçun", unit: "söm", money: true }],
    example: (f) => (n(f.earlyPenaltyPerMin) ? `Misol: smena 18:00 gaça, tanaffus 13:00–14:00. Xodim 15:00 da ketsa 180 daqiqa: ${som(180 * n(f.earlyPenaltyPerMin))}.` : null) },
  { kind: "break", title: "Tanaffusdan kech qaytiş", icon: Coffee,
    text: "Xodim botda «Tanaffusga çiqdim» va «Qaytdim» ni bosadi. Tanaffus tugaşidan keyin smena imtiyozidan ko‘p kech qaytsa, tanaffus oxiridan sanalgan har daqiqa uçun.",
    inputs: [{ field: "breakPenaltyPerMin", label: "Har daqiqa uçun", unit: "söm", money: true }],
    example: (f) => (n(f.breakPenaltyPerMin) ? `Misol: tanaffus 14:00 da tugaydi, xodim 14:25 da qaytsa 25 daqiqa: ${som(25 * n(f.breakPenaltyPerMin))}.` : null) },
  { kind: "no_checkout", title: "Chiqiş belgilanmagan kun", icon: DoorOpen,
    text: "Kirişni belgilab, ketayotganda çiqişni belgilamagan har kun uçun. Qachon ketgani noma’lum bölgani uçun alohida jarima.",
    inputs: [{ field: "noCheckoutPenalty", label: "Har kun uçun", unit: "söm", money: true }],
    example: (f) => (n(f.noCheckoutPenalty) ? `Misol: oyda 2 kun çiqiş belgilanmasa ${som(2 * n(f.noCheckoutPenalty))}.` : null) },
  { kind: "lesson", title: "Darsga keçikiş (öqituvçi)", icon: MonitorPlay,
    text: "Öqituvçi har darsda «Darsni boşladim» ni bosadi. Kech bosilgan har daqiqa uçun; ketma-ket darslarda 10 daqiqa öz-özidan ayiriladi. Umuman boşlanmagan darsda butun dars vaqti keçikiş hisoblanadi. «Darsni tugatdim» filialdan taşqarida bosilsa har dars uçun alohida summa.",
    inputs: [
      { field: "lessonLatePerMin", label: "Har daqiqa uçun", unit: "söm", money: true },
      { field: "lessonOutsidePenalty", label: "Filialdan taşqarida tugatiş", unit: "söm", money: true },
    ],
    example: (f) => (n(f.lessonLatePerMin) || n(f.lessonOutsidePenalty)
      ? `Misol: oyda 20 daqiqa keçikiş va 1 marta filialdan taşqarida tugatsa ${som(20 * n(f.lessonLatePerMin) + n(f.lessonOutsidePenalty))}.` : null) },
  { kind: "weekly_review", title: "Haftalik sörovnoma töldirilmasa", icon: ClipboardList,
    text: "Öqituvçi va support har hafta (duşanbadan yakşanbagaça) har öquvçisi haqida sörovnoma töldiradi: xulq, uy vazifasi, tuşuniş, yodlaş. Töldirilmagan har öquvçi uçun hafta tugagach shu summa ushlanadi.",
    inputs: [{ field: "weeklyReviewPenalty", label: "Har öquvçi uçun", unit: "söm", money: true }],
    example: (f) => (n(f.weeklyReviewPenalty) ? `Misol: bir haftada 3 ta öquvçi uçun töldirilmasa ${som(3 * n(f.weeklyReviewPenalty))}.` : null) },
  { kind: "task", title: "Vazifa muddatida bajarilmasa", icon: ListChecks,
    text: "Vazifaning hamma qadamlari muddat kuni tugaguncha belgilanmasa (yoki keyin bajarilsa), har şunday vazifa uçun oy oxirida oylikdan ushlanadi. Muddatsiz vazifalarga jarima yozilmaydi.",
    inputs: [{ field: "taskOverduePenalty", label: "Har vazifa uçun", unit: "söm", money: true }],
    example: (f) => (n(f.taskOverduePenalty) ? `Misol: oyda 2 ta vazifa muddatida bajarilmasa ${som(2 * n(f.taskOverduePenalty))}.` : null) },
];

/** Ruxsat bilan: HR tasdiqlagan kech kelish, erta ketish va dam olish kuni uchun yengil jarima. */
const PERMIT_GROUPS: FineGroup[] = [
  { kind: "permit", title: "Ruxsat bilan kech keliş yoki erta ketiş", icon: Clock,
    text: "Xodim ruxsat sörab, menejer va HR tasdiqlagan bölsa asosiy jarima olinmaydi. Ruxsat bilan ötkazilgan har daqiqa uçun shu yengil summa ushlanadi. Bö‘sh qoldirsangiz jarima yöq.",
    inputs: [{ field: "permitPenaltyPerMin", label: "Har daqiqa uçun", unit: "söm", money: true }],
    example: (f) => (n(f.permitPenaltyPerMin) ? `Misol: ruxsat bilan 16:00 da ketdi, smena 18:00 gaça: 120 daqiqa, ${som(120 * n(f.permitPenaltyPerMin))}.` : null) },
  { kind: "permit", title: "Ruxsat bilan dam olish kuni", icon: CalendarCheck,
    text: "«Dam olish kuni» turidagi tasdiqlangan ruxsat uçun har kun. Yillik ta’til va kasallik hisobga olinmaydi.",
    inputs: [{ field: "permitDayPenalty", label: "Har kun uçun", unit: "söm", money: true }],
    example: (f) => (n(f.permitDayPenalty) ? `Misol: oyda 1 kun ruxsat bilan dam olsa ${som(n(f.permitDayPenalty))}.` : null) },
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
  const [tab, setTab] = useState<"rules" | "permit">("rules");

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
      <div className="mb-4 inline-flex rounded-xl border border-gray-200 bg-white p-1 text-sm font-semibold">
        {([["rules", "Qoidabuzarlik uçun"], ["permit", "Ruxsat bilan (yengil)"]] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`rounded-lg px-4 py-2 ${tab === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>
      <FineSettings groups={tab === "rules" ? GROUPS : PERMIT_GROUPS} />

      <div className="mb-3 mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">Jarimalar tarixi</h2>
          <p className="mt-0.5 text-sm text-gray-500">Oylik hisoblanganda yoziladi. Nohaq jarimani bekor qilsangiz, oylik qayta hisoblanadi.</p>
        </div>
        <div className="flex items-center gap-2">
          {month ? <MonthSwitch value={month} onChange={setMonth} /> : <button type="button" className={secondaryButton} onClick={() => setMonth(currentMonth())}>Oy böyiça</button>}
          <button type="button" className={month ? secondaryButton : `${secondaryButton} !bg-gray-900 !text-white`} onClick={() => setMonth("")}>Hammasi</button>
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

function FineSettings({ groups }: { groups: FineGroup[] }) {
  const [global, setGlobal] = useState<Partial<PayLayer> | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    getPaySettings().then((d) => { setGlobal((d.global ?? {}) as Partial<PayLayer>); setError(""); }).catch((e: Error) => setError(e.message));
  }, []);
  useEffect(load, [load]);
  if (!global) return <div className="mb-6"><ErrorNote message={error} />{!error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}</div>;
  return (
    <div className="mb-2 grid gap-3 lg:grid-cols-2">
      {groups.map((g) => <FineCard key={g.title} group={g} values={global} onSaved={load} />)}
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
    && group.inputs.filter((i) => !i.money && !i.optional).every((i) => values[i.field] != null);
  const example = group.example?.(form) ?? null;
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
            {i.hint && <span className="mt-1 block text-xs font-normal text-gray-500">{i.hint}</span>}
          </label>
        ))}
      </div>
      {example && <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{example}</p>}
      <ErrorNote message={error} />
      <div className="mt-3 flex items-center justify-end gap-3">
        {msg && !dirty && <span className="text-sm text-green-700">{msg}</span>}
        <button type="button" className={primaryButton} disabled={busy || !dirty} onClick={() => void save()}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </section>
  );
}
