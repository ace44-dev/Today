import { useEffect, useState } from 'react';
import { LoaderCircle, Wallet } from 'lucide-react';
import { getMyPay, type MyPay } from '../services/academicApi';

const money = (value: number) => `${Math.round(value).toLocaleString('en-US')} söm`;

const STATUS: Record<string, string> = {
  draft: 'hisoblangan, tasdiqlanmagan',
  approved: 'tasdiqlangan',
  paid: 'tölangan',
};

const monthLabel = (month: string) => {
  const [year, m] = month.split('-').map(Number);
  return new Date(year, m - 1, 1).toLocaleDateString('uz-UZ', { month: 'long', year: 'numeric' });
};

/** Xodimning o'z oyligi: belgilangan oylik, oxirgi HR oylik hisobi va shu oydagi KPI. Faqat ko'rish uchun. */
export default function MyPayCard() {
  const [data, setData] = useState<MyPay | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyPay().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Oylik yuklanmadi.'));
  }, []);

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="flex items-center gap-2 text-base font-bold text-gray-900"><Wallet size={18} className="text-green-700" /> Oyligim</h3>
      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
      {!data && !error && <p className="mt-3 flex items-center gap-2 text-sm text-gray-500"><LoaderCircle size={15} className="animate-spin" /> Yuklanmoqda…</p>}
      {data && (
        <div className="mt-4 space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-xs text-gray-500">Belgilangan oylik</dt>
              <dd className="mt-1 text-lg font-bold text-gray-900">{data.salary > 0 ? money(data.salary) : 'belgilanmagan'}</dd>
            </div>
            <div className="rounded-xl bg-gray-50 p-3">
              <dt className="text-xs text-gray-500">KPI ({monthLabel(data.month)})</dt>
              <dd className="mt-1 text-lg font-bold text-green-700">{money(data.kpi)}</dd>
            </div>
          </dl>
          {data.payroll ? (
            <div className="rounded-xl border border-gray-200 p-3 text-sm">
              <p className="font-semibold text-gray-900">{monthLabel(data.payroll.month)}: {STATUS[data.payroll.status] ?? data.payroll.status}</p>
              <div className="mt-2 grid gap-1 text-gray-600">
                <span>Oylik: {money(data.payroll.base)}</span>
                {data.payroll.deductions > 0 && <span className="text-red-600">Ushlanmalar va jarimalar: −{money(data.payroll.deductions)}</span>}
                {data.payroll.adjustments !== 0 && <span>Qöşimça: {data.payroll.adjustments > 0 ? '+' : '−'}{money(Math.abs(data.payroll.adjustments))}</span>}
                <span className="font-semibold text-gray-900">Tölanadi: {money(data.payroll.net)}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-500">Oylik hisob-kitobi hali qilinmagan.</p>
          )}
          {(data.payouts ?? []).length > 0 && (
            <div className="rounded-xl border border-gray-200 p-3 text-sm">
              <p className="font-semibold text-gray-900">{monthLabel(data.month)}: qölingizga berilgan</p>
              <ul className="mt-2 grid gap-1 text-gray-600">
                {(data.payouts ?? []).map((p, i) => (
                  <li key={i}>{p.kind === 'advance' ? 'Avans' : 'Oylik'}: {money(p.amount)} · {p.method === 'cash' ? 'naqd' : 'kartaga'} · {new Date(p.createdAt).toLocaleDateString('ru-RU')}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
