import { useCallback, useEffect, useState } from "react";
import { Save, Target } from "lucide-react";
import {
  getFinanceDaily,
  getFinanceFilials,
  getFinancePlan,
  setFinanceTarget,
  type FinanceDailyRow,
  type FinanceFilial,
  type FinancePlanItem,
} from "../services/academicApi";
import { ErrorNote } from "./studentUi";
import { EmptyState, inputClass, money, primaryButton } from "./ui";
import MoneyInput from "../components/MoneyInput";

const currentMonth = () => new Date().toISOString().slice(0, 7);

/**
 * Moliyachining oylik rejasi. Tushum guruh filiali bo'yicha hisoblanadi, mukofot KPI'ga yoziladi:
 * foiz = yig'ilgan / reja × 100, mukofot = mukofot summasi × foiz / 100.
 * Superadmin hamma moliyachini boshqaradi; moliyachi faqat o'zinikini ko'radi.
 */
export default function FinancePlanTab({ isAdmin }: { isAdmin: boolean }) {
  const [period, setPeriod] = useState(currentMonth());
  const [items, setItems] = useState<FinancePlanItem[]>([]);
  const [filials, setFilials] = useState<FinanceFilial[]>([]);
  const [dailyFilial, setDailyFilial] = useState("");
  const [days, setDays] = useState<FinanceDailyRow[]>([]);
  const [totals, setTotals] = useState({ cash: 0, card: 0, transfer: 0, total: 0 });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [plan, daily] = await Promise.all([
        getFinancePlan(period),
        getFinanceDaily(period, dailyFilial ? Number(dailyFilial) : undefined),
      ]);
      setItems(plan.items);
      setDays(daily.days);
      setTotals(daily.totals);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reja ma’lumotini yuklab bölmadi.");
    } finally {
      setLoading(false);
    }
  }, [period, dailyFilial]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void getFinanceFilials().then(setFilials).catch(() => undefined); }, []);

  async function save(item: FinancePlanItem, next: { filialId: number | null; plan: number; bonus: number }) {
    setError("");
    setNotice("");
    try {
      await setFinanceTarget(item.userId, next);
      setNotice(`${item.fullName}: reja saqlandi, mukofot KPI'ga yozildi.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Rejani saqlab bölmadi.");
    }
  }

  const mine = !isAdmin ? items[0] : undefined;

  return (
    <div className="space-y-6 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm font-semibold text-gray-700">Oy
          <input type="month" value={period} max={currentMonth()} onChange={(e) => e.target.value && setPeriod(e.target.value)} className="ml-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm" />
        </label>
        <p className="text-xs text-gray-500">Tölov guruh filialiga hisoblanadi. Mukofot = mukofot summasi × bajarilgan foiz; u KPI bölimiga yoziladi.</p>
      </div>
      <ErrorNote message={error} />
      {notice && <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800" role="status">{notice}</p>}

      {!isAdmin && (
        mine && mine.filialId ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Stat label="Filial" value={mine.filialName ?? "—"} />
            <Stat label="Oylik reja" value={money(mine.plan)} />
            <Stat label="Yig‘ilgan" value={money(mine.collected)} />
            <Stat label="Bajarilgan" value={`${mine.pct.toFixed(1)}%`} />
            <Stat label="Mukofot (KPI)" value={money(mine.bonusAmount)} hint={`Reja qoldig‘i: ${money(mine.remaining)}`} />
          </div>
        ) : (
          <EmptyState icon={<Target size={34} />} title="Filial biriktirilmagan" text="Administrator sizni filialga biriktirgach, shu filial tölovlari va rejangiz körinadi." />
        )
      )}

      {isAdmin && (
        loading && items.length === 0 ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> :
        items.length === 0 ? <EmptyState icon={<Target size={34} />} title="Moliyaçilar yöq" text="Avval Foydalanuvçilar bölimida moliyaçi (buxgalter) hisobi yarating." /> : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Moliyaçi</th><th className="px-4 py-3">Filial</th><th className="px-4 py-3">Oylik reja</th><th className="px-4 py-3">Mukofot (100%)</th>
                  <th className="px-4 py-3 text-right">Yig‘ilgan</th><th className="px-4 py-3 text-right">%</th><th className="px-4 py-3 text-right">KPI mukofoti</th><th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((item) => <PlanRow key={`${item.userId}-${period}`} item={item} filials={filials} onSave={save} />)}
              </tbody>
            </table>
          </div>
        )
      )}

      <div>
        <div className="mb-2 flex flex-wrap items-center gap-3">
          <h3 className="text-base font-bold text-gray-900">Kunlik jadval</h3>
          {isAdmin && (
            <select aria-label="Filial" value={dailyFilial} onChange={(e) => setDailyFilial(e.target.value)} className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm">
              <option value="">Barça filiallar</option>
              {filials.map((filial) => <option key={filial.id} value={filial.id}>{filial.name}</option>)}
            </select>
          )}
        </div>
        {days.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 p-6 text-center text-sm text-gray-500">Bu oyda guruhga bog‘langan tölov yöq.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-4 py-3">Sana</th><th className="px-4 py-3 text-right">Naqd</th><th className="px-4 py-3 text-right">Karta</th><th className="px-4 py-3 text-right">Ötkazma</th><th className="px-4 py-3 text-right">Kun jami</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {days.map((day) => (
                  <tr key={day.date}>
                    <td className="px-4 py-3 font-semibold text-gray-900">{day.date}</td>
                    <td className="px-4 py-3 text-right">{day.cash ? money(day.cash) : "—"}</td>
                    <td className="px-4 py-3 text-right">{day.card ? money(day.card) : "—"}</td>
                    <td className="px-4 py-3 text-right">{day.transfer ? money(day.transfer) : "—"}</td>
                    <td className="px-4 py-3 text-right font-semibold">{money(day.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-50 font-bold text-gray-900">
                  <td className="px-4 py-3">Jami</td>
                  <td className="px-4 py-3 text-right">{money(totals.cash)}</td>
                  <td className="px-4 py-3 text-right">{money(totals.card)}</td>
                  <td className="px-4 py-3 text-right">{money(totals.transfer)}</td>
                  <td className="px-4 py-3 text-right">{money(totals.total)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4">
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className="mt-1 text-lg font-bold text-gray-900">{value}</p>
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function PlanRow({ item, filials, onSave }: {
  item: FinancePlanItem;
  filials: FinanceFilial[];
  onSave: (item: FinancePlanItem, next: { filialId: number | null; plan: number; bonus: number }) => Promise<void>;
}) {
  const [filialId, setFilialId] = useState(item.filialId ? String(item.filialId) : "");
  const [plan, setPlan] = useState(String(item.plan || ""));
  const [bonus, setBonus] = useState(String(item.bonus || ""));
  const [saving, setSaving] = useState(false);
  const dirty = filialId !== (item.filialId ? String(item.filialId) : "") || Number(plan || 0) !== item.plan || Number(bonus || 0) !== item.bonus;

  return (
    <tr>
      <td className="px-4 py-3 font-semibold text-gray-900">{item.fullName}</td>
      <td className="px-4 py-3">
        <select aria-label={`${item.fullName} filiali`} value={filialId} onChange={(e) => setFilialId(e.target.value)} className={inputClass}>
          <option value="">Biriktirilmagan</option>
          {filials.map((filial) => <option key={filial.id} value={filial.id}>{filial.name}</option>)}
        </select>
      </td>
      <td className="px-4 py-3"><MoneyInput decimals min={0} value={plan} onChange={(e) => setPlan(e.target.value)} className={inputClass} /></td>
      <td className="px-4 py-3"><MoneyInput decimals min={0} value={bonus} onChange={(e) => setBonus(e.target.value)} className={inputClass} /></td>
      <td className="whitespace-nowrap px-4 py-3 text-right">{money(item.collected)}</td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold">{item.pct.toFixed(1)}%</td>
      <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-green-700">{money(item.bonusAmount)}</td>
      <td className="px-4 py-3 text-right">
        <button
          type="button"
          disabled={!dirty || saving}
          onClick={async () => { setSaving(true); try { await onSave(item, { filialId: filialId ? Number(filialId) : null, plan: Number(plan || 0), bonus: Number(bonus || 0) }); } finally { setSaving(false); } }}
          className={primaryButton}
        ><Save size={16} /> Saqlaş</button>
      </td>
    </tr>
  );
}
