import type { MyKpi } from '../services/kpiApi';

export const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
export const periodLabel = (period: string) => { const [year, month] = period.split('-'); return `${MONTHS[Number(month) - 1]} ${year}`; };
export const currentPeriod = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`; };
/** 1250000 → "1 250 000" (brauzer tiliga bog'liq bo'lmagan, bo'shliq bilan). */
export const num = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
export const sum = (value: number) => `${num(value)} söm`;
export const signed = (value: number) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${num(Math.abs(value))} söm`;

export type MonthKpi = MyKpi['months'][number];

/** Oy KPI sining manbalar bo'yicha bo'linishi (nol bo'lmaganlari). */
export const PARTS: { key: keyof MonthKpi; label: string; bar: string }[] = [
  { key: 'resultsAmount', label: 'Natijalar', bar: 'bg-emerald-500' },
  { key: 'eventsAmount', label: 'Tadbirlar', bar: 'bg-sky-500' },
  { key: 'attendanceAmount', label: 'Davomat', bar: 'bg-violet-500' },
  { key: 'ledgerAmount', label: 'Anketa va varaq', bar: 'bg-amber-500' },
  { key: 'tasksAmount', label: 'Vazifalar', bar: 'bg-indigo-500' },
  { key: 'penaltyAmount', label: 'Olib qöyilgan', bar: 'bg-red-500' },
];
