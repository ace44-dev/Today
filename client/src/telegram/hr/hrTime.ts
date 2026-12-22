/** Toshkent vaqti (UTC+5, yozgi vaqtsiz) bo'yicha yordamchilar. Server vaqtiga tuzatma `offsetMs` bilan beriladi. */
const TZ = 5 * 3600_000;
const pad = (value: number) => String(value).padStart(2, '0');

export const localParts = (ms: number) => {
  const d = new Date(ms + TZ);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mm: d.getUTCMinutes(), ss: d.getUTCSeconds(), wd: d.getUTCDay() === 0 ? 7 : d.getUTCDay() };
};
export const clockText = (ms: number, seconds = false) => {
  const p = localParts(ms);
  return `${pad(p.hh)}:${pad(p.mm)}${seconds ? `:${pad(p.ss)}` : ''}`;
};
export const timeOf = (iso: string | null) => (iso ? clockText(new Date(iso).getTime()) : '—');
export const dateKey = (ms: number) => { const p = localParts(ms); return `${p.y}-${pad(p.m)}-${pad(p.d)}`; };
export const shiftDate = (key: string, days: number) => dateKey(new Date(`${key}T00:00:00Z`).getTime() - TZ + days * 86_400_000 + TZ);

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const WEEKDAYS = ['Yakşanba', 'Düşanba', 'Seşanba', 'Çorşanba', 'Payşanba', 'Juma', 'Şanba'];
export const monthTitle = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
export const longDate = (key: string) => {
  const d = new Date(`${key}T00:00:00Z`);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].toLowerCase()}, ${WEEKDAYS[d.getUTCDay()].toLowerCase()}`;
};
export const shiftMonth = (month: string, step: number) => {
  const total = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + step;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
};
export const durationText = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} soat${m ? ` ${m} daq` : ''}` : `${m} daq`;
};
