import { useEffect, useState } from "react";
import MonthSwitch from "../admin/MonthSwitch";
import { getUserRole } from "../services/auth";
import { getMyProjectEarnings, type MyProjectEarnings } from "../services/projectsApi";
import { Banknote, ChevronDown, Gauge } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { uzNum } from "../lib/num";
import { dmy } from "../services/dates";

type Student = { studentId: string; studentName: string; fee: number; pct: number; perLesson: number; attended: number; missed: number; earned: number };
type Group = { groupId: number | null; name: string; earned: number; students: Student[] };
type KpiItem = { id: number; kind: string; amount: number; label: string | null; createdAt: string };
export type MyEarnings = {
  period: string; role: "teacher" | "support"; lessonsTotal: number; attended: number; missed: number;
  groups: Group[]; kpiTotal: number; kpi: KpiItem[]; total: number;
  /** Darslar uchun oylik to'langan bo'lsa: summa va sana. */
  paid?: { amount: number; paidAt: string } | null;
};

const getMyEarnings = (period: string) => adminApi<MyEarnings>(`/finance/teacher-earnings/me?period=${period}`);
const sum = (value: number) => `${uzNum.format(Math.round(value))} söm`;
const currentPeriod = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; };
const dateText = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}`; };

/**
 * O'qituvchi (yoki support) oyligi: kelgan har dars × (kurs narxi ÷ 12,5 × o'quvchi foizi) + KPI.
 * Kelmagan o'quvchi darsi hisoblanmaydi (uni support o'tadi). Pastda KPI tarixi.
 */
export default function MyEarningsCard() {
  const [period, setPeriod] = useState(currentPeriod());
  const [data, setData] = useState<MyEarnings | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    getMyEarnings(period).then((d) => { setData(d); setError(""); }).catch((e: Error) => { setData(null); setError(e.message); });
  }, [period]);

  const support = data?.role === "support";
  return (
    <section aria-label="Oyligim" className="my-4 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold"><Banknote size={18} /> Oyligim</h3>
        <MonthSwitch value={period} onChange={setPeriod} />
      </div>
      <p className="mt-1 text-sm text-gray-500">
        {support
          ? "Siz ötgan qoldirilgan darslar: har dars uçun kurs narxi ÷ 12,5 × şu öquvçining foizi."
          : "Öquvçi kelgan har dars uçun: kurs narxi ÷ 12,5 × şu öquvçining foizi. Kelmagan kun hisoblanmaydi, u darsni support ötadi."}
      </p>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {!support && <ProjectPay period={period} />}
      {data && (
        <>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <Tile label={support ? "Qoldirilgan darslar" : "Darslar uçun"} value={sum(data.lessonsTotal)} />
            <Tile label="KPI" value={sum(data.kpiTotal)} />
            <Tile label="Jami" value={sum(data.total)} strong />
          </div>
          {data.paid
            ? <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">Darslar uçun {sum(data.paid.amount)} tölandi · {dmy(new Date(data.paid.paidAt))}</p>
            : data.lessonsTotal > 0 && <p className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">Bu oy uçun hali tölanmagan</p>}
          <p className="mt-2 text-xs text-gray-500">
            {support ? `${data.attended} ta dars ötildi` : `${data.attended} ta dars hisoblandi${data.missed ? ` · ${data.missed} ta dars öquvçi kelmagani uçun hisoblanmadi` : ""}`}
          </p>

          {data.groups.length === 0
            ? <p className="mt-3 text-sm text-gray-500">Bu oyda hisoblangan dars yöq.</p>
            : <div className="mt-3 divide-y divide-gray-100 rounded-xl border border-gray-100">
              {data.groups.map((g) => {
                const key = `${g.groupId ?? g.name}`;
                const isOpen = open === key;
                return (
                  <div key={key}>
                    <button type="button" className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen}>
                      <span className="font-semibold">{g.name} <span className="font-normal text-gray-500">· {g.students.length} öquvçi</span></span>
                      <span className="flex items-center gap-2 font-semibold tabular-nums">{sum(g.earned)}<ChevronDown size={16} className={isOpen ? "rotate-180" : ""} /></span>
                    </button>
                    {isOpen && (
                      <div className="overflow-x-auto px-3 pb-3">
                        <table className="w-full min-w-[480px] text-xs">
                          <thead className="text-left text-gray-500"><tr>
                            <th className="py-1 font-medium">Öquvçi</th><th className="py-1 text-right font-medium">Kurs narxi</th>
                            <th className="py-1 text-right font-medium">Foiz</th><th className="py-1 text-right font-medium">1 dars</th>
                            <th className="py-1 text-right font-medium">{support ? "Ötildi" : "Keldi"}</th>
                            {!support && <th className="py-1 text-right font-medium">Kelmadi</th>}
                            <th className="py-1 text-right font-medium">Summa</th>
                          </tr></thead>
                          <tbody>
                            {g.students.map((s) => (
                              <tr key={s.studentId} className="border-t border-gray-50">
                                <td className="py-1.5">{s.studentName}</td>
                                <td className="py-1.5 text-right tabular-nums">{sum(s.fee)}</td>
                                <td className="py-1.5 text-right tabular-nums">{s.pct} %</td>
                                <td className="py-1.5 text-right tabular-nums">{sum(s.perLesson)}</td>
                                <td className="py-1.5 text-right tabular-nums">{s.attended}</td>
                                {!support && <td className="py-1.5 text-right tabular-nums text-gray-500">{s.missed}</td>}
                                <td className="py-1.5 text-right font-semibold tabular-nums">{sum(s.earned)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>}

          <h4 className="mt-5 flex items-center gap-2 text-sm font-bold"><Gauge size={16} /> KPI tarixi</h4>
          {data.kpi.length === 0
            ? <p className="mt-1 text-sm text-gray-500">Bu oyda KPI yozuvi yöq.</p>
            : <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-100 text-sm">
              {data.kpi.map((k) => (
                <li key={k.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0"><span className="block truncate">{k.label ?? k.kind}</span><span className="text-xs text-gray-500">{dateText(k.createdAt)}</span></span>
                  <b className={`shrink-0 tabular-nums ${k.amount < 0 ? "text-red-600" : "text-green-700"}`}>{k.amount > 0 ? "+" : ""}{sum(k.amount)}</b>
                </li>
              ))}
            </ul>}
        </>
      )}
    </section>
  );
}

/** Davlat loyihalari (2+6, UzEdu) ulushi: oddiy kurslar oyligidan alohida, faqat loyiha o'quvchisi bo'lsa ko'rinadi. */
function ProjectPay({ period }: { period: string }) {
  const [data, setData] = useState<MyProjectEarnings | null>(null);
  // 2+6 loyiha ulushi faqat o'qituvchida bor (server ham faqat teacher'ga beradi); support va boshqalarda so'ralmaydi.
  const isTeacher = getUserRole() === "teacher";
  useEffect(() => { if (isTeacher) getMyProjectEarnings(period).then(setData).catch(() => setData(null)); }, [period, isTeacher]);
  if (!data || (!data.students && !data.earned)) return null;
  return (
    <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
      <p className="text-sm font-bold text-sky-900">Loyiha oyligi (2+6, UzEdu)</p>
      <p className="text-xs text-sky-800">Oddiy kurslar oyligidan alohida. Loyiha oyi tugab, pul tuşgaç yoziladi. {data.students} ta loyiha öquvçisi.</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Tile label="Hisoblandi" value={sum(data.earned)} strong />
        <Tile label="Berildi" value={sum(data.paid)} />
      </div>
      {data.items.length > 0 && (
        <ul className="mt-2 divide-y divide-sky-100 text-xs">
          {data.items.map((i, n) => (
            <li key={n} className="flex justify-between gap-2 py-1.5">
              <span className="min-w-0 truncate">{i.fullName} · {i.projectName}, {i.no}-oy{i.kind === "self" ? `, davomat ${i.attendancePct ?? 0} %` : ""}</span>
              <b className="tabular-nums">{sum(i.amount)}</b>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Tile({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl px-3 py-2.5 ${strong ? "bg-green-50" : "bg-gray-50"}`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`mt-0.5 text-sm font-bold tabular-nums ${strong ? "text-green-800" : ""}`}>{value}</p>
    </div>
  );
}
