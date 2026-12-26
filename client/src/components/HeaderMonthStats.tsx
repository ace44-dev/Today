import { useEffect, useRef, useState } from "react";
import { ChevronDown, Wallet } from "lucide-react";

import { getMyMonth, type MyMonth } from "../services/financeControlApi";
import "./header-month-stats.css";

const REFRESH_MS = 5 * 60_000;
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];

const num = (value: number) => new Intl.NumberFormat("uz-UZ").format(Math.round(value));
const sign = (value: number) => (value < 0 ? "−" : value > 0 ? "+" : "");

function Row({ label, value, tone, strong }: { label: string; value: string; tone?: "good" | "bad"; strong?: boolean }) {
  return (
    <div className={`mg-stats-row${strong ? " is-strong" : ""}${tone ? ` is-${tone}` : ""}`}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

/**
 * Yuqori paneldagi "mening oyim": KPI, jarimalar va qolgan oylik bir qarashda; bosilsa to'liq tafsilot ochiladi.
 * Oylik hisoblanmaydigan rollarda (masalan superadmin) hech narsa ko'rsatilmaydi.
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
  const fines = data.fines + data.kpiPenalty;
  const monthName = MONTHS[Number(data.month.slice(5, 7)) - 1] ?? data.month;

  return (
    <div className="mg-stats" ref={box}>
      <button type="button" className="mg-stats-btn" aria-expanded={open} onClick={() => setOpen((value) => !value)} title={`${monthName} oyi: KPI, jarimalar va oylik`}>
        <span className={`mg-stat${fines > 0 ? " is-bad" : ""}`}>Jarima <b>{fines > 0 ? `−${num(fines)}` : "0"}</b></span>
        <span className="mg-stat is-main"><Wallet size={14} />Qoldi <b>{num(data.remaining)}</b></span>
        <ChevronDown size={14} className="mg-stats-caret" />
      </button>
      {open && (
        <div className="mg-stats-pop" role="dialog" aria-label="Oylik tafsiloti">
          <div className="mg-stats-title">{monthName[0].toUpperCase() + monthName.slice(1)} oyi hisobi</div>
          <Row label="Oylik (jarimalardan keyin)" value={`${num(data.salary)} söm`} />
          {data.lessonPay > 0 && <Row label="Darslar uchun" value={`${num(data.lessonPay)} söm`} />}
          {(data.kpiEarned !== 0 || data.kpiPenalty > 0) && <Row label="KPI (topilgan)" value={`${sign(data.kpiEarned)}${num(data.kpiEarned)} söm`} tone={data.kpiEarned > 0 ? "good" : undefined} />}
          {data.kpiPenalty > 0 && <Row label="KPI dan olib qo‘yilgan" value={`−${num(data.kpiPenalty)} söm`} tone="bad" />}
          {data.fines > 0 && <Row label="Oylikdan jarimalar (HR)" value={`−${num(data.fines)} söm`} tone="bad" />}
          {data.loan > 0 && <Row label="Kredit ushlanmasi" value={`−${num(data.loan)} söm`} />}
          <Row label="Jami hisoblandi" value={`${num(data.total)} söm`} strong />
          <Row label="Berilgan (avans va oylik)" value={`${num(data.paid)} söm`} />
          <Row label="Qoldi" value={`${num(data.remaining)} söm`} strong tone="good" />
          <p className="mg-stats-note">Hisob oy davomida o‘zgaradi. Rasmiy summa to‘lov paytida tasdiqlanadi.</p>
        </div>
      )}
    </div>
  );
}
