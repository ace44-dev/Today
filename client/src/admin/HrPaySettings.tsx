import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Pencil, Plus } from "lucide-react";
import {
  PAY_FIELDS, SALARY_FIELDS, getHrStructure, getPaySettings, listEmployees, savePaySettings,
  type EmployeeListItem, type HrDepartment, type PayField, type PayLayer, type PayScope, type PaySettingRow, type PaySettings,
} from "../services/hrApi";
import MoneyInput from "../components/MoneyInput";
import { ErrorNote } from "./studentUi";
import { Dialog, inputClass, money, primaryButton, secondaryButton } from "./ui";

const LABEL: Record<PayField, string> = {
  monthlySalary: "Oylik maoş",
  probationDays: "Sinov kunlari",
  probationDailyPay: "Kunlik töv",
  testQuestionCount: "Test savollari",
  passPercent: "Ötiş foizi",
  maxRetries: "Qayta urinişlar",
  testIntervalDays: "Davriy test",
  latePenaltyPerMin: "Kech qolish jarimasi",
  lateFreeMin: "Oyiga bepul kechikish",
  vacationDaysPerYear: "Yillik ta‘til",
  latePenaltyPerTime: "Har kechikiş uçun",
  leaveFreeDaysPerMonth: "Oyiga jarimasiz ta‘til",
  leavePenaltyPerDay: "Ortiqça ta‘til kuni uçun",
  examMinPercent: "Imtihonda eng kam natija",
  examPenalty: "Past natija uçun",
  absentPenaltyPerDay: "Ruxsatsiz kelmagan kun uçun",
  courseExamPenalty: "Yo‘riqnoma imtihonidan ötolmaslik",
  lateBigAfterMin: "Katta kechikiş çegarasi",
  lateBigPenalty: "Katta kechikiş jarimasi",
  earlyPenaltyPerMin: "Ruxsatsiz erta ketiş (daqiqasiga)", breakPenaltyPerMin: "Tanaffusdan kech qaytiş (daqiqasiga)", noCheckoutPenalty: "Chiqiş belgilanmagan kun",
  permitPenaltyPerMin: "Ruxsat bilan kech/erta (daqiqasiga)", permitDayPenalty: "Ruxsat bilan dam olish kuni",
  lessonLatePerMin: "Darsga keçikiş (daqiqasiga)", lessonOutsidePenalty: "Darsni filialdan taşqarida tugatiş", weeklyReviewPenalty: "Haftalik sörovnoma (har öquvçi)", taskOverduePenalty: "Vazifa muddati (har vazifa)",
};
const SUFFIX: Record<PayField, string> = {
  monthlySalary: "söm", probationDays: "kun", probationDailyPay: "söm", testQuestionCount: "ta", passPercent: "%", maxRetries: "marta", testIntervalDays: "kunda bir", latePenaltyPerMin: "söm / daq", lateFreeMin: "daq", vacationDaysPerYear: "kun / yil",
  latePenaltyPerTime: "söm", leaveFreeDaysPerMonth: "kun", leavePenaltyPerDay: "söm / kun", examMinPercent: "%", examPenalty: "söm", absentPenaltyPerDay: "söm / kun", courseExamPenalty: "söm", lateBigAfterMin: "daqiqa", lateBigPenalty: "söm", earlyPenaltyPerMin: "söm / daqiqa", breakPenaltyPerMin: "söm / daqiqa", noCheckoutPenalty: "söm / kun", permitPenaltyPerMin: "söm / daqiqa", permitDayPenalty: "söm / kun",
  lessonLatePerMin: "söm", lessonOutsidePenalty: "söm", weeklyReviewPenalty: "söm", taskOverduePenalty: "söm",
};
const EMPTY: PayLayer = { monthlySalary: null, probationDays: null, probationDailyPay: null, testQuestionCount: null, passPercent: null, maxRetries: null, testIntervalDays: null, latePenaltyPerMin: null, lateFreeMin: null, vacationDaysPerYear: null, latePenaltyPerTime: null, leaveFreeDaysPerMonth: null, leavePenaltyPerDay: null, examMinPercent: null, examPenalty: null, absentPenaltyPerDay: null, courseExamPenalty: null, lateBigAfterMin: null, lateBigPenalty: null, earlyPenaltyPerMin: null, breakPenaltyPerMin: null, noCheckoutPenalty: null, permitPenaltyPerMin: null, permitDayPenalty: null, lessonLatePerMin: null, lessonOutsidePenalty: null, weeklyReviewPenalty: null, taskOverduePenalty: null };

const show = (field: PayField, value: number | null) =>
  value == null ? "—" : MONEY_SHOWN.includes(field) ? money(value) : `${value} ${SUFFIX[field]}`;
const MONEY_SHOWN: readonly PayField[] = ["monthlySalary", "probationDailyPay", "latePenaltyPerTime", "examPenalty", "absentPenaltyPerDay"];
const layerOf = (row?: PaySettingRow | null): PayLayer =>
  row ? Object.fromEntries(PAY_FIELDS.map((f) => [f, row[f]])) as PayLayer : EMPTY;
/** Yuqori qatlamlardan meros: pastki qatlamda bo'sh maydonlarni yuqoridagi to'ldiradi. */
const inherit = (...layers: PayLayer[]): PayLayer =>
  Object.fromEntries(PAY_FIELDS.map((f) => [f, layers.find((l) => l[f] != null)?.[f] ?? null])) as PayLayer;

type Target = { scope: PayScope; refId: number | null; title: string; inherited: PayLayer; value: PayLayer };

/** Maosh va sinov: 3 qatlam (umumiy → lavozim → xodim). Pastdagisi yuqoridagini bosadi. */
/** `fields`: qaysi maydonlar ko'rsatiladi va saqlanadi (Maoş va sinov yoki Jarimalar). Boshqa maydonlarga tegilmaydi. */
/** `globalOnly`: faqat umumiy qiymat (lavozim va xodim bo'yicha alohida emas), masalan Jarimalar. */
export default function HrPaySettings({ fields = SALARY_FIELDS, title = "Maoş va sinov muddati", hint, globalOnly = false }: { fields?: readonly PayField[]; title?: string; hint?: string; globalOnly?: boolean } = {}) {
  const [data, setData] = useState<PaySettings | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [error, setError] = useState("");
  const [target, setTarget] = useState<Target | null>(null);
  const [picking, setPicking] = useState(false);

  const load = useCallback(async () => {
    try {
      const [s, st, e] = await Promise.all([getPaySettings(), getHrStructure(), listEmployees({})]);
      setData(s); setStructure(st); setEmployees(e.items.filter((x) => x.status !== "dismissed"));
    } catch (err) { setError((err as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const global = useMemo(() => layerOf(data?.global), [data]);
  const positionRows = useMemo(() => {
    const byId = new Map((data?.positions ?? []).map((row) => [row.refId, row]));
    return structure.flatMap((dep) => dep.positions.map((pos) => ({ id: pos.id, name: pos.name, department: dep.name, row: byId.get(pos.id) ?? null })));
  }, [data, structure]);
  const positionLayer = useCallback((positionId: number | null) =>
    layerOf((data?.positions ?? []).find((row) => row.refId === positionId)), [data]);

  const openGlobal = () => setTarget({ scope: "global", refId: null, title: "Umumiy sozlama", inherited: EMPTY, value: global });
  const openPosition = (p: (typeof positionRows)[number]) =>
    setTarget({ scope: "position", refId: p.id, title: `${p.name} (${p.department})`, inherited: global, value: layerOf(p.row) });
  const openEmployee = (row: PaySettingRow) => {
    const emp = employees.find((e) => e.id === row.refId);
    setTarget({ scope: "employee", refId: row.refId, title: row.refName ?? "Xodim", inherited: inherit(positionLayer(emp?.positionId ?? null), global), value: layerOf(row) });
  };
  const addEmployee = (emp: EmployeeListItem) => {
    setPicking(false);
    setTarget({ scope: "employee", refId: emp.id, title: emp.fullName, inherited: inherit(positionLayer(emp.positionId ?? null), global), value: EMPTY });
  };

  const taken = new Set((data?.employees ?? []).map((row) => row.refId));
  return (
    <section className="mb-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-900"><Banknote size={18} />{title}</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-gray-500">{globalOnly ? "Hamma xodimga bitta qiymat qo‘llanadi." : "Qiymat xodimga, bo‘lmasa lavozimga, bo‘lmasa umumiy sozlamadan olinadi. Bo‘sh qoldirilgan maydon yuqoridan meros bo‘ladi."}{hint ? ` ${hint}` : ""}</p>
        </div>
        <button className={secondaryButton} type="button" onClick={openGlobal}><Pencil size={15} />Umumiy sozlama</button>
      </div>
      <ErrorNote message={error} />

      <div className="mb-4 grid gap-2 rounded-2xl border border-gray-200 bg-white p-4 sm:grid-cols-4 lg:grid-cols-7">
        {fields.map((f) => (
          <div key={f}><div className="text-xs text-gray-500">{LABEL[f]}</div><div className="mt-0.5 text-sm font-bold text-gray-900">{show(f, global[f])}</div></div>
        ))}
      </div>

      {!globalOnly && (<>
      <SettingsTable fields={fields}
        title="Lavozimlar bo‘yicha"
        empty="Lavozimlar yo‘q. Avval xodim kartasida bo‘lim va lavozim qo‘shing."
        rows={positionRows.map((p) => ({ key: `p${p.id}`, name: p.name, sub: p.department, layer: layerOf(p.row), inherited: global, onEdit: () => openPosition(p) }))}
      />
      <SettingsTable fields={fields}
        title="Xodimga alohida"
        empty="Alohida sozlama berilgan xodim yo‘q."
        action={<button className={primaryButton} type="button" onClick={() => setPicking(true)}><Plus size={15} />Xodim qo‘şiş</button>}
        rows={(data?.employees ?? []).map((row) => {
          const emp = employees.find((e) => e.id === row.refId);
          return { key: `e${row.id}`, name: row.refName ?? "Xodim", sub: emp?.positionName ?? "", layer: layerOf(row), inherited: inherit(positionLayer(emp?.positionId ?? null), global), onEdit: () => openEmployee(row) };
        })}
      />
      </>)}

      {target && <PayDialog fields={fields} target={target} onClose={() => setTarget(null)} onSaved={async () => { setTarget(null); await load(); }} />}
      {picking && (
        <Dialog title="Xodim tanlaş" description="Alohida maoş yoki sinov shartlari beriladigan xodim." onClose={() => setPicking(false)}>
          <div className="max-h-80 space-y-1 overflow-y-auto">
            {employees.filter((e) => !taken.has(e.id)).map((e) => (
              <button key={e.id} type="button" className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-gray-50" onClick={() => addEmployee(e)}>
                <span className="font-medium text-gray-900">{e.fullName}</span><span className="text-gray-500">{e.positionName ?? "—"}</span>
              </button>
            ))}
          </div>
        </Dialog>
      )}
    </section>
  );
}

type TableRow = { key: string; name: string; sub: string; layer: PayLayer; inherited: PayLayer; onEdit: () => void };

function SettingsTable({ fields, title, rows, empty, action }: { fields: readonly PayField[]; title: string; rows: TableRow[]; empty: string; action?: React.ReactNode }) {
  return (
    <div className="mb-4">
      <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-bold text-gray-800">{title}</h3>{action}</div>
      {rows.length === 0 ? <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">{empty}</p> : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="min-w-full text-sm">
            <thead><tr className="border-b border-gray-100 text-left text-xs text-gray-500">
              <th className="px-4 py-2.5 font-medium">Nomi</th>
              {fields.map((f) => <th key={f} className="px-3 py-2.5 font-medium whitespace-nowrap">{LABEL[f]}</th>)}
              <th className="w-10" />
            </tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-b border-gray-50 last:border-0">
                  <td className="px-4 py-2.5"><div className="font-medium text-gray-900">{row.name}</div>{row.sub && <div className="text-xs text-gray-500">{row.sub}</div>}</td>
                  {fields.map((f) => row.layer[f] !== null
                    ? <td key={f} className="px-3 py-2.5 font-semibold whitespace-nowrap text-gray-900">{show(f, row.layer[f])}</td>
                    : <td key={f} className="px-3 py-2.5 whitespace-nowrap text-gray-400" title="Yuqoridan meros">{show(f, row.inherited[f])}</td>)}
                  <td className="px-2"><button type="button" className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100" aria-label="O‘zgartiriş" onClick={row.onEdit}><Pencil size={15} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function PayDialog({ fields, target, onClose, onSaved }: { fields: readonly PayField[]; target: Target; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<Record<PayField, string>>(
    () => Object.fromEntries(PAY_FIELDS.map((f) => [f, target.value[f] === null ? "" : String(target.value[f])])) as Record<PayField, string>,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isGlobal = target.scope === "global";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const layer = Object.fromEntries(fields.map((f) => [f, form[f].trim() === "" ? null : Number(form[f])])) as PayLayer;
      await savePaySettings(target.scope, target.refId, layer);
      await onSaved();
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={target.title} description={isGlobal ? "Hamma xodimga standart qiymatlar." : "Bo‘sh qoldirilgan maydon yuqoridan meros bo‘ladi (kulrang qiymat)."} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => (
          <label key={f} className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">{LABEL[f]} <span className="font-normal text-gray-400">({SUFFIX[f]})</span></span>
            {SUFFIX[f].startsWith("söm")
              ? <MoneyInput className={inputClass} value={form[f]} placeholder={target.inherited[f] === null ? "belgilanmagan" : String(target.inherited[f])}
                  onChange={(e) => setForm((s) => ({ ...s, [f]: e.target.value.replace(/[^\d]/g, "") }))} />
              : <input className={`${inputClass} disabled:bg-gray-50 disabled:text-gray-500`} inputMode="numeric" value={form[f]}
                  placeholder={target.inherited[f] === null ? "belgilanmagan" : String(target.inherited[f])}
                  onChange={(e) => setForm((s) => ({ ...s, [f]: e.target.value.replace(/[^\d]/g, "") }))} />}
          </label>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={busy}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}
