import { Link } from "react-router-dom";
import { panelPath } from "../services/subdomains";
import { ArrowDownRight, ArrowUpRight, PiggyBank, Target, TriangleAlert } from "lucide-react";
import { getAnalytics, getMonthPlan, type Analytics, type MonthPlan } from "../services/academicApi";
import { Shares } from "./analytics-charts";
import { pctText } from "./analytics-utils";
import { Card, Kpi } from "./AnalyticsBooksExpenses";
import { som, useLoaded } from "./analytics-loaded";
import "./analytics.css";

/**
 * Superadmin Moliya sahifasi tepasi: tanlangan davrdagi moliyaviy ahvol.
 * Tushum, chiqim (hamma moddasi), sof foyda, qarzdorlik va oylik reja; pastda pul qayerga ketgani.
 */
export default function FinanceOverview({ from, to, refreshKey }: { from: string; to: string; refreshKey: number }) {
  const key = `${from}|${to}|${refreshKey}`;
  const { data, error } = useLoaded<{ a: Analytics; plan: MonthPlan | null }>(
    async () => {
      const [a, plan] = await Promise.all([getAnalytics(from, to), getMonthPlan().catch(() => null)]);
      return { a, plan };
    },
    key,
  );
  if (error) return <p role="alert" className="an-error mb-4">{error}</p>;
  if (!data) return <div className="an-skeleton mb-4" aria-busy="true" style={{ height: 132 }} />;

  const m = data.a.money;
  const income = m.course + m.book;
  const parts = [
    { label: "Xarajatlar", value: m.expenses },
    { label: "Xodimlar oyligi", value: m.payroll },
    { label: "Öqituvçilar oyligi", value: m.teacherPay },
    { label: "Support oyligi", value: m.supportPay },
    { label: "KPI", value: m.kpi },
    { label: "Kitob tannarxi", value: m.bookCost },
  ];
  const spend = parts.reduce((sum, part) => sum + part.value, 0);
  const profit = income - spend;
  const plan = data.plan;

  return (
    <div className="an-page mb-4">
      <div className="an-kpis">
        <Kpi icon={<ArrowUpRight size={18} />} label="Tuşum" value={income} tone="green" hint={`kurs ${som(m.course)} · kitob ${som(m.book)}`} />
        <Kpi icon={<ArrowDownRight size={18} />} label="Çiqim" value={spend} tone="amber" hint={`xarajat ${som(m.expenses)} · oyliklar ${som(m.payroll + m.teacherPay + m.supportPay)}`} />
        <Kpi icon={<PiggyBank size={18} />} label="Sof foyda" value={profit} tone={profit >= 0 ? "green" : "red"} hint={income > 0 ? `tuşumning ${pctText(Math.round((profit / income) * 1000) / 10)}` : "tuşum yöq"} />
        <Kpi icon={<TriangleAlert size={18} />} label="Qarzdorlik" value={data.a.debt.total} tone="red" hint={`${data.a.debt.debtors} ta qarzdor (hozir)`} />
        {plan && <Kpi icon={<Target size={18} />} label="Oylik reja" value={plan.collected} hint={`${plan.percent.toFixed(1).replace(".", ",")} % · reja ${som(plan.plan)}`} />}
      </div>
      <Card title="Pul qayerga ketdi" note={<>Tanlangan davrdagi çiqim moddalari. Batafsil: <Link to={panelPath("/admin/analytics")} className="font-semibold text-green-700 hover:underline">Analitika</Link>, xarajatlar: <Link to={panelPath("/admin/expenses")} className="font-semibold text-green-700 hover:underline">Xarajatlar</Link>.</>} wide>
        <Shares format={som} rows={parts.filter((part) => part.value > 0)} empty="Bu davrda çiqim yöq." />
      </Card>
    </div>
  );
}
