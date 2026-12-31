import { useEffect, useState } from "react";
import { getAccountantsPlan, type AccountantsPlan } from "../services/academicApi";
import { money } from "../admin/ui";

const part = (p: { expected: number; paid: number }) =>
  p.expected > 0 ? <><b className="text-gray-900">{money(p.paid)}</b><span className="block text-xs text-gray-500">{money(p.expected)} dan</span></> : <span className="text-gray-400">—</span>;

const tone = (percent: number | null) =>
  percent === null ? "text-gray-400" : percent >= 90 ? "text-green-700" : percent >= 70 ? "text-amber-700" : "text-red-600";

/**
 * Har moliyachi shu oy qancha yig'di: kurs, kitob va 2+6 (o'quvchi qismi) alohida, so'ng jami foiz.
 * Bosh moliyachi KPI'si shu foizlarning o'rtachasidan hisoblanadi.
 */
export default function AccountantsPlanTable() {
  const [data, setData] = useState<AccountantsPlan | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getAccountantsPlan().then(setData).catch((err) => setError(err instanceof Error ? err.message : "Yuklab bölmadi"));
  }, []);

  if (error) return <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>;
  if (!data) return null;
  return (
    <section className="rounded-2xl border border-gray-200 bg-white" aria-label="Moliyaçilar plani">
      <div className="flex flex-wrap items-end justify-between gap-2 px-5 pt-4">
        <div>
          <h3 className="font-bold text-gray-900">Moliyaçilar şu oy qança yiğdi</h3>
          <p className="text-sm text-gray-500">Kurs, kitob va 2+6 (öquvçi tölaydigan qismi). Bosh moliyaçi KPI’si foizlarning örtaçasidan.</p>
        </div>
        <p className="text-sm text-gray-600">Örtaça <b className={`text-lg ${tone(data.rows.length ? data.average : null)}`}>{data.rows.length ? `${data.average}%` : "—"}</b></p>
      </div>
      {data.rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-gray-500">Faol moliyaçi yöq.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] whitespace-nowrap text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-5 py-2.5">Moliyaçi</th>
                <th className="px-3 py-2.5 text-right">Kurs</th>
                <th className="px-3 py-2.5 text-right">Kitob</th>
                <th className="px-3 py-2.5 text-right">2+6</th>
                <th className="px-3 py-2.5 text-right">Jami yiğildi</th>
                <th className="px-5 py-2.5 text-right">Bajarildi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.rows.map((r) => (
                <tr key={r.userId}>
                  <td className="px-5 py-2.5"><b className="text-gray-900">{r.fullName}</b><span className="block text-xs text-gray-500">{r.filialName}</span></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{part(r.course)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{part(r.book)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{part(r.project)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{part({ expected: r.expected, paid: r.paid })}</td>
                  <td className={`px-5 py-2.5 text-right text-base font-bold tabular-nums ${tone(r.percent)}`}>{r.percent === null ? "plan yöq" : `${r.percent}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
