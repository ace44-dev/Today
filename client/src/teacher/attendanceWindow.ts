import { useEffect, useState } from 'react';
import type { AttendanceWindow } from '../services/teacherApi';

/** Toshkent vaqtida SS:DD (server ham shu zonada hisoblaydi). */
const timeFormat = new Intl.DateTimeFormat('uz-UZ', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent' });
export const clockOf = (iso: string) => timeFormat.format(new Date(iso));

/** Davomat vaqti o'tishini sahifa qayta yuklanmasdan ko'rsatish uchun joriy vaqt (har 15 soniyada yangilanadi). */
export function useNow(intervalMs = 15_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Serverdan kelgan holat + soat: «open» muddati o'tgan bo'lsa «locked» deb hisoblanadi (saqlashni baribir server tekshiradi). */
export function effectiveState(win: AttendanceWindow | undefined | null, now: number): AttendanceWindow['state'] {
  if (!win) return 'taken';
  if (win.state === 'open' && win.deadlineAt && now > new Date(win.deadlineAt).getTime()) return 'locked';
  return win.state;
}

/** Qulf turi: «all» — dars jurnali umuman o'zgartirilmaydi, «attendance» — faqat davomat belgilari, null — erkin. */
export function lockOf(win: AttendanceWindow | undefined | null, now: number): 'all' | 'attendance' | null {
  const state = effectiveState(win, now);
  return state === 'locked' ? 'all' : state === 'taken_by_staff' ? 'attendance' : null;
}

export type AttendanceNoteInfo = { tone: 'wait' | 'open' | 'urgent' | 'locked' | 'staff'; text: string };

/** Banner matni. `taken` (o'qituvchi o'zi olgan) va jadvalsiz darslar uchun null. */
export function attendanceNote(win: AttendanceWindow | undefined | null, now: number): AttendanceNoteInfo | null {
  if (!win) return null;
  const state = effectiveState(win, now);
  if (state === 'taken') return null;
  if (state === 'taken_by_staff') return { tone: 'staff', text: 'Davomatni menejer oldi. Davomat o‘zgarmaydi, baholarni to‘ldirishingiz mumkin.' };
  if (state === 'locked') return { tone: 'locked', text: `Davomat vaqti o‘tdi (dars boshlanganidan ${win.graceMinutes} daqiqa). Davomatni menejer oladi, shundan keyin baholarni to‘ldirishingiz mumkin.` };
  if (!win.startsAt || !win.deadlineAt) return null;
  if (now < new Date(win.startsAt).getTime()) return { tone: 'wait', text: `Dars ${clockOf(win.startsAt)} da boshlanadi. Davomatni dars boshlanganidan keyin ${win.graceMinutes} daqiqa ichida oling.` };
  const left = Math.max(1, Math.ceil((new Date(win.deadlineAt).getTime() - now) / 60_000));
  return { tone: left <= 5 ? 'urgent' : 'open', text: `Davomatni ${left} daqiqa ichida oling (${clockOf(win.deadlineAt)} gacha), aks holda uni menejer oladi.` };
}
