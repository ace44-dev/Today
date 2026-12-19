import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { Gauge } from 'lucide-react';
import { getMyKpi, KPI_ROLES, type MyKpi } from '../services/kpiApi';
import { getAdminUser } from '../services/auth';
import KpiPage from './KpiPage';
import './kpi-pill.css';
import { currentPeriod, sum } from './kpiFormat';

const PARAM = 'kpi';
const REFRESH_MS = 60_000;

/**
 * Topbardagi KPI tabletkasi: shu oy KPI 0 bo'lsa topbar toza turadi, yoza boshlagach chiqadi.
 * Bosilsa to'liq KPI sahifasi ochiladi (manzilga `?kpi=1` qo'shiladi, "Orqaga" tugmasi yopadi).
 */
export default function KpiPill() {
  const role = getAdminUser()?.role;
  const enabled = Boolean(role && KPI_ROLES.includes(role));
  const [data, setData] = useState<MyKpi | null>(null);
  const [params, setParams] = useSearchParams();
  const [gain, setGain] = useState(0);
  const open = enabled && params.get(PARAM) === '1';

  const load = useCallback(() => {
    getMyKpi().then((next) => {
      setData((previous) => {
        const period = currentPeriod();
        const before = previous?.months.find((m) => m.period === period)?.kpiAmount;
        const after = next.months.find((m) => m.period === period)?.kpiAmount ?? 0;
        // Yangi KPI yozilganda qisqa "+summa" belgisi chiqadi (birinchi yuklashda emas).
        if (previous && before !== undefined && after > before) setGain(after - before);
        else if (previous && before === undefined && after > 0) setGain(after);
        return next;
      });
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [enabled, load]);

  useEffect(() => {
    if (!gain) return undefined;
    const timer = window.setTimeout(() => setGain(0), 6000);
    return () => window.clearTimeout(timer);
  }, [gain]);

  if (!enabled) return null;
  const month = data?.months.find((item) => item.period === currentPeriod())?.kpiAmount ?? 0;

  const setOpen = (value: boolean) => {
    const next = new URLSearchParams(params);
    if (value) next.set(PARAM, '1'); else next.delete(PARAM);
    setParams(next, { replace: !value });
  };

  return (
    <>
      {month !== 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="KPI: tarix va tafsilotlar"
          aria-label={`KPI ${sum(month)}. Tafsilotlarni ochish`}
          className={`kpi-pill${month < 0 ? ' is-negative' : ''}`}
        >
          <span className="kpi-pill-icon"><Gauge size={15} aria-hidden="true" /></span>
          <span className="kpi-pill-label">KPI</span>
          <b>{sum(month)}</b>
          {gain > 0 && <span className="kpi-gain">+{sum(gain)}</span>}
        </button>
      )}
      {open && createPortal(<KpiPage data={data} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}
