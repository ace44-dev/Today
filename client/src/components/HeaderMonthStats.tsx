import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { getMyMonth, type MyMonth } from "../services/financeControlApi";
import { assetUrl } from "../services/siteApi";
import { roleLabel } from "../admin/staffRoles";
import "./header-month-stats.css";
import { uzNum } from "../lib/num";

const REFRESH_MS = 5 * 60_000;
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

const num = (value: number) => uzNum.format(Math.round(value));
/** Yuqori panel uchun qisqa: 3,2 mln · 250 ming · 900. */
const short = (value: number) => {
  const v = Math.abs(value);
  if (v >= 1_000_000) return `${(Math.round(v / 100_000) / 10).toString().replace(".", ",")} mln`;
  if (v >= 1_000) return `${Math.round(v / 1_000)} ming`;
  return num(v);
};
const signed = (value: number) => `${value < 0 ? "−" : ""}${short(value)}`;

function Row({ label, value, tone, strong, sub }: { label: string; value: string; tone?: "good" | "bad"; strong?: boolean; sub?: boolean }) {
  return (
    <div className={`mg-stats-row${strong ? " is-strong" : ""}${tone ? ` is-${tone}` : ""}${sub ? " is-sub" : ""}`}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

/**
 * Yuqori paneldagi "mening oyim": Oylik, KPI, Avans, Jarima va Amaldagi pul bir qarashda.
 * Bosilsa to'liq hisob va har bir jarimaning sababi ochiladi. Oylik hisoblanmaydigan rollarda hech narsa ko'rsatilmaydi.
 */
export default function HeaderMonthStats() {
  const [data, setData] = useState<MyMonth | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const load = () => getMyMonth().then((next) => alive && setData(next)).catch(() => undefined);
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const esc = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  if (!data || !data.applicable) return null;
  const monthName = MONTHS[Number(data.month.slice(5, 7)) - 1] ?? data.month;
  // Eski server javobi uchun zaxira hisob.
  const p = data.parts ?? {
    pay: data.salary + data.lessonPay + data.fines, kpi: data.kpiEarned, fines: data.fines + data.kpiPenalty,
    advance: data.advance ?? 0, other: data.loan + data.paid - (data.advance ?? 0), current: data.remaining,
  };
  const reasons = data.fineItems ?? [];
  const paidSalary = Math.max(0, data.paid - p.advance);

  return (
    <div className="mg-stats" ref={box}>
      <button type="button" className="mg-stats-btn" aria-expanded={open} onClick={() => setOpen((value) => !value)}
        title={`${monthName} oyi: oylik, KPI, avans, jarima va amaldagi pul. Bosing: batafsil`}>
        <span className="mg-stat is-pay"><small>Oylik</small><b>{short(p.pay)}</b></span>
        <span className="mg-stat is-kpi"><small>KPI</small><b>{p.kpi > 0 ? `+${short(p.kpi)}` : "0"}</b></span>
        <span className="mg-stat is-adv"><small>Avans</small><b>{p.advance > 0 ? `−${short(p.advance)}` : "0"}</b></span>
        <span className={`mg-stat is-fine${p.fines > 0 ? " is-bad" : ""}`}><small>Jarima</small><b>{p.fines > 0 ? `−${short(p.fines)}` : "0"}</b></span>
        <span className={`mg-stat is-main${p.current < 0 ? " is-neg" : ""}`}><small>Amaldagi pul</small><b>{signed(p.current)}</b></span>
        <ChevronDown size={14} className="mg-stats-caret" />
      </button>
      {open && (
        <div className="mg-stats-pop" role="dialog" aria-label="Oylik tafsiloti">
          <div className="mg-stats-who">
            {data.avatarUrl ? <img src={assetUrl(data.avatarUrl)} alt="" /> : <span aria-hidden="true">{(data.fullName || "?").trim().charAt(0).toUpperCase()}</span>}
            <div>
              <b>{data.fullName || "Mening oyim"}</b>
              <small>{data.role ? `${roleLabel(data.role as Parameters<typeof roleLabel>[0])} · ` : ""}{monthName} oyi hisobi</small>
            </div>
          </div>
          <Row label="Oylik (tölig oy)" value={`${num(p.pay)} söm`} />
          {p.earned !== undefined && data.days && data.days.passed < data.days.total && (
            <Row label={`Şu kungaça işlangani (${data.days.passed}/${data.days.total} kun)`} value={`${num(p.earned)} söm`} sub />
          )}
          {data.lessonPay > 0 && (data.base ?? 0) > 0 && <Row label="şundan darslar uçun" value={`${num(data.lessonPay)} söm`} sub />}
          <Row label="KPI va mukofot" value={p.kpi > 0 ? `+${num(p.kpi)} söm` : "0 söm"} tone={p.kpi > 0 ? "good" : undefined} />
          <Row label="Jarima" value={p.fines > 0 ? `−${num(p.fines)} söm` : "0 söm"} tone={p.fines > 0 ? "bad" : undefined} />
          {reasons.length > 0 && (
            <ul className="mg-stats-reasons" aria-label="Jarima sabablari">
              {reasons.map((reason, index) => (
                <li key={index}><span>{reason.label}</span><b>−{num(reason.amount)}</b></li>
              ))}
            </ul>
          )}
          {p.fines > 0 && reasons.length === 0 && <p className="mg-stats-hint">Sabablari oylik varaqasi hisoblanganda çiqadi.</p>}
          <Row label="Avans (berilgan)" value={p.advance > 0 ? `−${num(p.advance)} söm` : "0 söm"} />
          {data.loan > 0 && <Row label="Avans / qarz uşlanmasi" value={`−${num(data.loan)} söm`} />}
          {paidSalary > 0 && <Row label="Oylikdan berilgan" value={`−${num(paidSalary)} söm`} />}
          <Row label="Amaldagi pul" value={`${p.current < 0 ? "−" : ""}${num(Math.abs(p.current))} söm`} strong tone={p.current < 0 ? "bad" : "good"} />
          {data.days && data.days.passed < data.days.total && <Row label="Oy oxirida jami qöliga tegadi" value={`${num(data.remaining)} söm`} sub />}
          <p className="mg-stats-note">Amaldagi pul = oylikning şu kungaça ötgan kunlar qismi + KPI − jarima − avans. Kun ötgan sari köpayib boradi; rasmiy summa tölov paytida tasdiqlanadi.</p>
        </div>
      )}
    </div>
  );
}
