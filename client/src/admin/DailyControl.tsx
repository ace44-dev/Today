import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { getDailyControl, type DailyControl as Data } from "../services/academicApi";
import { panelPath } from "../services/subdomains";
import { money } from "./ui";

function Block({ title, to, children }: { title: string; to: string; children: ReactNode }) {
  return (
    <Link to={panelPath(to)} className="dc-block">
      <span className="dc-title">{title}<ArrowUpRight size={14} /></span>
      {children}
    </Link>
  );
}

/** Rahbar har kuni 5 daqiqada ko'radigan asosiy holat: sotuv, saqlab qolish, qarz, guruhlar. */
export default function DailyControl({ debt }: { debt: { debtors: number; total: number } | null }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getDailyControl().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Yuklab bölmadi.")); }, []);

  const s = data?.sales;
  const r = data?.retention;
  const g = data?.groups;
  const occupancy = g && g.seats > 0 ? Math.round((g.filled / g.seats) * 100) : null;
  return (
    <section className="cd-card dc-card" aria-label="Bugungi nazorat">
      <div className="cd-card-head"><div><h3>Bugungi nazorat</h3><p>Asosiy bölimlar holati, tanlangan filial böyiça</p></div></div>
      {error && <p role="alert" className="cd-error">{error}</p>}
      <div className="dc-grid">
        <Block title="Sotuv bölimi, bugun" to="/admin/sales-overview">
          <span className="dc-funnel">
            <span><b>{s ? s.today.leads : "—"}</b><small>lid tuşdi</small></span>
            <span><b>{s ? s.today.came : "—"}</b><small>markazga keldi</small></span>
            <span><b>{s ? s.today.paid : "—"}</b><small>töladi</small></span>
          </span>
          <span className="dc-note">{s ? `Şu oy: ${s.month.leads} lid, ${s.month.came} keldi, ${s.month.paid} töladi${s.pool ? `. Umumiy bazada ${s.pool} ta lid kutmoqda` : ""}` : " "}</span>
        </Block>
        <Block title="Saqlab qoliş" to="/admin/retention">
          <b className={`dc-big${r && r.percent !== null ? (r.passed ? " is-good" : " is-bad") : ""}`}>{r && r.percent !== null ? `${r.percent}%` : "—"}</b>
          <span className="dc-note">{!r ? " " : r.total === 0 ? `Şu oy hali hisob yöq. Maqsad ${r.threshold}%` : `${r.total} öquvçidan ${r.retained} tasi qoldi. Maqsad ${r.threshold}%`}</span>
        </Block>
        <Block title="Qarzdorlik" to="/admin/finance">
          <b className={`dc-big${debt && debt.total > 0 ? " is-bad" : ""}`}>{debt ? money(debt.total) : "—"}</b>
          <span className="dc-note">{debt ? (debt.debtors ? `${debt.debtors} ta öquvçi qarzdor` : "Qarzdor yöq") : " "}</span>
        </Block>
        <Block title="Guruhlar" to="/admin/groups">
          <span className="dc-funnel">
            <span><b>{g ? g.active : "—"}</b><small>faol</small></span>
            <span><b>{g ? g.waiting : "—"}</b><small>kutilayotgan</small></span>
          </span>
          <span className="dc-note">{g ? `${occupancy !== null ? `Örinlar ${occupancy}% band` : "Örin belgilanmagan"}${g.waiting ? `. Kutilayotgan guruhlarda ${g.waitingStudents} öquvçi` : ""}` : " "}</span>
        </Block>
      </div>
    </section>
  );
}
