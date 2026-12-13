import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Download } from "lucide-react";
import { formatIsoDate } from "../services/dates";
import { daysAgoIso, downloadCsv, money, todayIso } from "../admin/ui";
import { isModuleSubdomain } from "../services/subdomains";
import MyKpiCard from '../results/MyKpiCard';
import { useLegal } from "./useLegal";
import { useCollection } from "./useCollection";
import { getCollection, isPromiseOverdue, STAGES, type Stage } from "./collectionStore";
import { LyBadge, LyEmpty } from "./lyUi";

const nf = new Intl.NumberFormat("uz-UZ");
const monthLabel = (key: string) => {
  const [y, m] = key.split("-");
  return `${m}.${y}`;
};
const daysBetween = (fromIso: string, toIso: string) => Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 86_400_000);

type PromiseRow = { caseId: string; name: string; date: string; amount: number };

/** Yuridik "Bugun" ekrani: nima shoshilinch, qaysi bosqichda qancha qarz, oylik natija va bonus. */
export default function LegalDashboardPage() {
  const { cases } = useLegal();
  const { byCase } = useCollection();
  const base = isModuleSubdomain("yurist") ? "" : "/yurist";
  const today = todayIso();
  const week = daysAgoIso(-7);

  const data = useMemo(() => {
    const open = cases.filter((item) => item.status === "new" || item.status === "in_progress");
    const resolved = cases.filter((item) => item.status === "resolved");
    const stageCount = Object.fromEntries(STAGES.map((s) => [s.id, 0])) as Record<Stage, number>;
    const stageDebt = Object.fromEntries(STAGES.map((s) => [s.id, 0])) as Record<Stage, number>;
    const overdue: PromiseRow[] = [];
    const upcoming: PromiseRow[] = [];
    for (const item of open) {
      const col = byCase[item.id] ?? getCollection(item.id);
      stageCount[col.stage] += 1;
      stageDebt[col.stage] += item.amount;
      for (const p of col.promises) {
        const row = { caseId: item.id, name: item.studentName, date: p.date, amount: p.amount };
        if (isPromiseOverdue(p)) overdue.push(row);
        else if (p.status === "pending" && p.date <= week) upcoming.push(row);
      }
    }
    overdue.sort((a, b) => a.date.localeCompare(b.date));
    upcoming.sort((a, b) => a.date.localeCompare(b.date));

    const months = new Map<string, { received: number; resolved: number; failed: number; recovered: number; bonus: number; bonusPaid: number }>();
    const slot = (key: string) => {
      if (!months.has(key)) months.set(key, { received: 0, resolved: 0, failed: 0, recovered: 0, bonus: 0, bonusPaid: 0 });
      return months.get(key)!;
    };
    for (const item of cases) slot(item.createdAt.slice(0, 7)).received += 1;
    for (const item of cases) {
      if (!item.resolvedAt) continue;
      const m = slot(item.resolvedAt.slice(0, 7));
      if (item.status === "resolved") {
        m.resolved += 1; m.recovered += item.recoveredAmount; m.bonus += item.bonus;
        if (item.bonusPaidAt) m.bonusPaid += item.bonus;
      } else if (item.status === "failed") m.failed += 1;
    }
    const report = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    const closed = resolved.length + cases.filter((item) => item.status === "failed").length;
    return {
      open, stageCount, stageDebt, overdue, upcoming, report,
      openDebt: open.reduce((sum, item) => sum + item.amount, 0),
      recovered: resolved.reduce((sum, item) => sum + item.recoveredAmount, 0),
      bonusUnpaid: resolved.filter((item) => !item.bonusPaidAt).reduce((sum, item) => sum + item.bonus, 0),
      successRate: closed ? Math.round((resolved.length / closed) * 100) : null,
      closed,
    };
  }, [cases, byCase, week]);

  const stageTotal = Object.values(data.stageCount).reduce((a, b) => a + b, 0);

  function exportReport() {
    downloadCsv(`yuridik-hisobot-${today}.csv`,
      ["Oy", "Kelgan", "Hal qilingan", "Hal bo‘lmagan", "Undirilgan", "Bonus", "To‘langan bonus"],
      data.report.map(([key, m]) => [monthLabel(key), m.received, m.resolved, m.failed, m.recovered, m.bonus, m.bonusPaid]));
  }

  const promiseRows = (rows: PromiseRow[], late: boolean) => (
    <ul className="ly-rows">
      {rows.map((row, index) => {
        const diff = daysBetween(row.date, today);
        return (
          <li key={`${row.caseId}-${index}`}>
            <Link to={`${base}/debtors?case=${encodeURIComponent(row.caseId)}`} className="ly-row">
              <span><b>{row.name}</b><small>{formatIsoDate(row.date)}</small></span>
              <span className="ly-row-end">
                <b>{money(row.amount)}</b>
                <small className={late ? "is-bad" : undefined}>{late ? `${diff} kun kechikdi` : diff === 0 ? "Bugun" : `${-diff} kundan keyin`}</small>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="ly-page">
      <MyKpiCard />
      <section className="ly-hero" aria-label="Bugungi holat">
        <div className="ly-hero-top">
          <div>
            <span className="ly-eyebrow">Bugungi holat · {formatIsoDate(today)}</span>
            <h2>
              {data.overdue.length > 0
                ? <><mark>{data.overdue.length} ta</mark> to‘lov va‘dasi muddatida bajarilmagan</>
                : <>Muddati o‘tgan va‘da yo‘q</>}
            </h2>
            <p className="lead">{data.open.length} ta ochiq ish · yaqin 7 kunda {data.upcoming.length} ta va‘da kutilmoqda.</p>
          </div>
          <Link to={`${base}/debtors`} className="ly-btn ly-btn--brass">Qarzdorlar bilan ishlash <ArrowRight size={18} strokeWidth={1.75} /></Link>
        </div>
        <div className="ly-hero-stats">
          <div className="ly-stat">
            <small>Ochiq ishlar</small>
            <strong>{data.open.length}</strong>
            <p>{data.overdue.length > 0 ? <span className="is-bad">{data.overdue.length} ta kechikkan</span> : "Kechikish yo‘q"}</p>
          </div>
          <div className="ly-stat">
            <small>Ochiq qarz</small>
            <strong>{nf.format(data.openDebt)}<span>so‘m</span></strong>
            <p>{data.open.length} ta qarzdor bo‘yicha</p>
          </div>
          <div className="ly-stat">
            <small>Undirilgan jami</small>
            <strong>{nf.format(data.recovered)}<span>so‘m</span></strong>
            <p>To‘lanmagan bonus: {money(data.bonusUnpaid)}</p>
          </div>
          <div className="ly-stat">
            <small>Muvaffaqiyat darajasi</small>
            <strong>{data.successRate === null ? "—" : `${data.successRate}%`}</strong>
            <p>{data.closed} ta yopilgan ish asosida</p>
          </div>
        </div>
      </section>

      <div className="ly-grid-2">
        <section className="ly-panel">
          <div className="ly-panel-head"><h2>Muddati o‘tgan va‘dalar <em>{data.overdue.length}</em></h2></div>
          {data.overdue.length === 0 ? <p className="ly-none">Muddati o‘tgan va‘da yo‘q.</p> : promiseRows(data.overdue, true)}
        </section>
        <section className="ly-panel">
          <div className="ly-panel-head"><h2>Yaqin 7 kundagi va‘dalar <em>{data.upcoming.length}</em></h2></div>
          {data.upcoming.length === 0 ? <p className="ly-none">Yaqin 7 kunda va‘da yo‘q.</p> : promiseRows(data.upcoming, false)}
        </section>
      </div>

      <section className="ly-panel">
        <div className="ly-panel-head">
          <h2>Undirish bosqichlari</h2>
          <Link to={`${base}/debtors`}>Qarzdorlarga o‘tish</Link>
        </div>
        <div className="ly-panel-body">
          <div className="ly-seg-bar" role="img" aria-label="Ochiq ishlarning bosqichlar bo‘yicha taqsimoti">
            {STAGES.filter((s) => data.stageCount[s.id] > 0).map((s) => (
              <span key={s.id} className={`ly-seg ly-seg--${s.id}`} style={{ flex: data.stageCount[s.id] }} title={`${s.label}: ${data.stageCount[s.id]}`} />
            ))}
          </div>
          <div className="ly-stage-list">
            {STAGES.map((s) => (
              <div key={s.id} className="ly-stage">
                <span className={`ly-dot ly-dot--${s.id}`} aria-hidden="true" />
                <span>{s.label}</span>
                <span className={data.stageCount[s.id] === 0 ? "is-zero" : undefined}><b>{data.stageCount[s.id]}</b></span>
                <span>{data.stageCount[s.id] ? money(data.stageDebt[s.id]) : "—"}</span>
              </div>
            ))}
          </div>
          {stageTotal === 0 && <p className="ly-none" style={{ padding: "12px 0 0" }}>Ochiq ish yo‘q.</p>}
        </div>
      </section>

      <section className="ly-panel">
        <div className="ly-panel-head">
          <h2>Oylik hisobot {data.bonusUnpaid > 0 && <LyBadge tone="warn">To‘lanmagan bonus: {money(data.bonusUnpaid)}</LyBadge>}</h2>
          <button type="button" className="ly-btn ly-btn--sm" onClick={exportReport} disabled={data.report.length === 0}><Download size={16} strokeWidth={1.75} /> CSV</button>
        </div>
        {data.report.length === 0 ? (
          <LyEmpty icon={<Download size={24} strokeWidth={1.5} />} title="Hisobot bo‘sh" text="Birinchi shikoyat kelib tushgach, oylik natijalar shu yerda ko‘rinadi." />
        ) : (
          <div className="ly-table-wrap">
            <table className="ly-table">
              <thead>
                <tr><th>Oy</th><th className="num">Kelgan</th><th className="num">Hal qilingan</th><th className="num">Hal bo‘lmagan</th><th className="num">Undirilgan</th><th className="num">Bonus</th><th className="num">To‘langan</th></tr>
              </thead>
              <tbody>
                {data.report.map(([key, m]) => (
                  <tr key={key}>
                    <td><b>{monthLabel(key)}</b></td>
                    <td className="num">{m.received}</td>
                    <td className="num">{m.resolved}</td>
                    <td className="num">{m.failed}</td>
                    <td className="num">{money(m.recovered)}</td>
                    <td className="num">{money(m.bonus)}</td>
                    <td className="num">{money(m.bonusPaid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
