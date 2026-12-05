/**
 * Tadbirlar va ulardagi rollar — namuna (mock) saqlash (`localStorage`).
 * Admin/menejer tadbir va rollarni yaratadi; o'qituvchi faol tadbirda bitta
 * rolni band qiladi. KPI tadbir YAKUNLANGANDA, qatnashgan o'qituvchilarga
 * beriladi. API ulanganda faqat shu fayl almashtiriladi.
 */
import type { ActionResult, KpiEntry } from './resultsStore';
import { createThread, getMessagesState, postMessage, setThreadStatus } from '../messages/messagesStore';

export type EventAssignment = {
  teacherId: number;
  teacherName: string;
  takenAt: string;
  /** Admin tadbirni yakunlashdan oldin "kelmadi" deb belgilashi mumkin. */
  attended: boolean;
  /** Apellyatsiya qabul qilinib, KPI qayta tiklangan vaqt. */
  restoredAt?: string;
};
export type EventRole = { id: string; name: string; kpi: number; slots: number; assignments: EventAssignment[] };
export type EventStatus = 'active' | 'completed' | 'cancelled';
export type TeacherEvent = {
  id: string;
  title: string;
  description: string;
  date: string; // YYYY-MM-DD
  time: string;
  place: string;
  status: EventStatus;
  roles: EventRole[];
  createdBy: string;
  createdAt: string;
  completedAt: string | null;
};
export type AppealKind = 'attendance' | 'other';
export type AppealStatus = 'pending' | 'accepted' | 'rejected';
export type EventAppeal = {
  id: string;
  eventId: string;
  roleId: string;
  teacherId: number;
  teacherName: string;
  kind: AppealKind;
  reason: string;
  status: AppealStatus;
  response: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
};
export const APPEAL_KINDS: { id: AppealKind; label: string }[] = [
  { id: 'attendance', label: 'Qatnashgan edim, lekin “kelmadi” deb belgilangan' },
  { id: 'other', label: 'Boshqa nomuvofiqlik (rol, KPI miqdori va h.k.)' },
];
type State = { events: TeacherEvent[]; appeals: EventAppeal[] };

const STORAGE_KEY = 'today_events_mock_v1';

function load(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (Array.isArray(parsed.events)) return { events: parsed.events, appeals: Array.isArray(parsed.appeals) ? parsed.appeals : [] };
    }
  } catch { /* buzilgan yozuv — bo'sh holatdan boshlaymiz */ }
  return { events: [], appeals: [] };
}

let state: State = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = load();
    emit();
  });
}

export const getEventsState = () => state;
export const subscribeEvents = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function persist(events: TeacherEvent[], appeals: EventAppeal[] = state.appeals): ActionResult {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ events, appeals }));
  } catch {
    return { ok: false, error: 'Brauzer xotirasi to‘ldi.' };
  }
  state = { events, appeals };
  emit();
  return { ok: true };
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const todayIso = () => new Date().toISOString().slice(0, 10);

export type NewEventInput = {
  title: string;
  description: string;
  date: string;
  time: string;
  place: string;
  roles: { name: string; kpi: number; slots: number }[];
  createdBy: string;
};

export function createEvent(input: NewEventInput): ActionResult {
  const title = input.title.trim();
  if (title.length < 3) return { ok: false, error: 'Tadbir nomini kiriting.' };
  if (!input.date) return { ok: false, error: 'Tadbir sanasini kiriting.' };
  if (input.date < todayIso()) return { ok: false, error: 'Tadbir sanasi o‘tib ketgan bo‘lmasligi kerak.' };
  const roles = input.roles.filter((role) => role.name.trim());
  if (roles.length === 0) return { ok: false, error: 'Kamida bitta rol qo‘shing.' };
  if (roles.some((role) => !(role.kpi > 0) || !(role.slots >= 1))) return { ok: false, error: 'Har bir rol uchun KPI va o‘rinlar soni 0 dan katta bo‘lishi kerak.' };
  const names = roles.map((role) => role.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return { ok: false, error: 'Rol nomlari takrorlanmasligi kerak.' };

  const event: TeacherEvent = {
    id: newId('evt'),
    title,
    description: input.description.trim(),
    date: input.date,
    time: input.time,
    place: input.place.trim(),
    status: 'active',
    roles: roles.map((role) => ({ id: newId('role'), name: role.name.trim(), kpi: Math.round(role.kpi), slots: Math.round(role.slots), assignments: [] })),
    createdBy: input.createdBy,
    createdAt: new Date().toISOString(),
    completedAt: null,
  };
  return persist([event, ...state.events]);
}

const update = (eventId: string, change: (event: TeacherEvent) => TeacherEvent | string) => {
  const target = state.events.find((event) => event.id === eventId);
  if (!target) return { ok: false, error: 'Tadbir topilmadi.' } as const;
  const next = change(structuredClone(target));
  if (typeof next === 'string') return { ok: false, error: next } as const;
  return persist(state.events.map((event) => event.id === eventId ? next : event));
};

/** O'qituvchi tadbirda bitta rolni band qiladi (har tadbirda faqat bitta rol). */
export function takeRole(eventId: string, roleId: string, teacherId: number, teacherName: string): ActionResult {
  return update(eventId, (event) => {
    if (event.status !== 'active') return 'Bu tadbir faol emas.';
    if (event.date < todayIso()) return 'Tadbir sanasi o‘tib ketgan.';
    if (event.roles.some((role) => role.assignments.some((item) => item.teacherId === teacherId))) return 'Siz bu tadbirda allaqachon rol band qilgansiz.';
    const role = event.roles.find((item) => item.id === roleId);
    if (!role) return 'Rol topilmadi.';
    if (role.assignments.length >= role.slots) return 'Bu rolning o‘rinlari band.';
    role.assignments.push({ teacherId, teacherName, takenAt: new Date().toISOString(), attended: true });
    return event;
  });
}

export function releaseRole(eventId: string, teacherId: number): ActionResult {
  return update(eventId, (event) => {
    if (event.status !== 'active') return 'Faol bo‘lmagan tadbirda rolni bekor qilib bo‘lmaydi.';
    for (const role of event.roles) role.assignments = role.assignments.filter((item) => item.teacherId !== teacherId);
    return event;
  });
}

/** Admin: o'qituvchi tadbirga kelmagan bo'lsa, KPI berilmasligi uchun belgilaydi. */
export function setAttendance(eventId: string, roleId: string, teacherId: number, attended: boolean): ActionResult {
  return update(eventId, (event) => {
    if (event.status !== 'active') return 'Yakunlangan tadbirni o‘zgartirib bo‘lmaydi.';
    const item = event.roles.find((role) => role.id === roleId)?.assignments.find((entry) => entry.teacherId === teacherId);
    if (!item) return 'Ishtirokchi topilmadi.';
    item.attended = attended;
    return event;
  });
}

export const completeEvent = (eventId: string): ActionResult => update(eventId, (event) => {
  if (event.status !== 'active') return 'Tadbir allaqachon yakunlangan yoki bekor qilingan.';
  event.status = 'completed';
  event.completedAt = new Date().toISOString();
  return event;
});

export const cancelEvent = (eventId: string): ActionResult => update(eventId, (event) => {
  if (event.status !== 'active') return 'Faqat faol tadbirni bekor qilish mumkin.';
  event.status = 'cancelled';
  return event;
});

/** O'qituvchi o'zi rol band qilgan tadbir bo'yicha nomuvofiqlik haqida apellyatsiya yuboradi. */
export function fileAppeal(eventId: string, teacherId: number, teacherName: string, kind: AppealKind, reason: string): ActionResult {
  const event = state.events.find((item) => item.id === eventId);
  if (!event) return { ok: false, error: 'Tadbir topilmadi.' };
  if (event.status === 'cancelled') return { ok: false, error: 'Bekor qilingan tadbir bo‘yicha apellyatsiya berib bo‘lmaydi.' };
  const role = event.roles.find((item) => item.assignments.some((entry) => entry.teacherId === teacherId));
  const mine = role?.assignments.find((entry) => entry.teacherId === teacherId);
  if (!role || !mine) return { ok: false, error: 'Siz bu tadbirda rol band qilmagansiz.' };
  const text = reason.trim();
  if (text.length < 10) return { ok: false, error: 'Nomuvofiqlikni batafsilroq yozing (kamida 10 belgi).' };
  if (kind === 'attendance' && mine.attended) return { ok: false, error: 'Siz “keldi” deb belgilangansiz — bu bo‘yicha apellyatsiya kerak emas.' };
  if (state.appeals.some((item) => item.eventId === eventId && item.teacherId === teacherId && item.status === 'pending')) {
    return { ok: false, error: 'Bu tadbir bo‘yicha apellyatsiyangiz ko‘rib chiqilmoqda.' };
  }
  const appeal: EventAppeal = {
    id: newId('appeal'), eventId, roleId: role.id, teacherId, teacherName, kind, reason: text,
    status: 'pending', response: '', createdAt: new Date().toISOString(), resolvedAt: null, resolvedBy: null,
  };
  const saved = persist(state.events, [appeal, ...state.appeals]);
  if (saved.ok) {
    // Apellyatsiya xabarlar bo'limida ham suhbat sifatida ochiladi.
    createThread({
      kind: 'appeal', subject: `Apellyatsiya: ${event.title}`, text: text, refId: appeal.id, teacherId, teacherName,
      author: { side: 'teacher', name: teacherName, roleLabel: 'O‘qituvchi' },
    });
  }
  return saved;
}

/** Admin apellyatsiyani ko'rib chiqadi. Qabul qilinsa va sabab "kelmadi" bo'lsa, qatnashish tiklanadi (KPI beriladi). */
export function resolveAppeal(appealId: string, decision: 'accepted' | 'rejected', response: string, by: string): ActionResult {
  const appeal = state.appeals.find((item) => item.id === appealId);
  if (!appeal) return { ok: false, error: 'Apellyatsiya topilmadi.' };
  if (appeal.status !== 'pending') return { ok: false, error: 'Bu apellyatsiya allaqachon ko‘rib chiqilgan.' };
  const text = response.trim();
  if (decision === 'rejected' && text.length < 5) return { ok: false, error: 'Rad etish sababini yozing.' };
  const at = new Date().toISOString();
  let events = state.events;
  if (decision === 'accepted' && appeal.kind === 'attendance') {
    events = events.map((event) => event.id !== appeal.eventId ? event : {
      ...event,
      roles: event.roles.map((role) => ({
        ...role,
        assignments: role.assignments.map((item) => item.teacherId === appeal.teacherId ? { ...item, attended: true, restoredAt: at } : item),
      })),
    });
  }
  const appeals = state.appeals.map((item) => item.id === appealId ? { ...item, status: decision, response: text, resolvedAt: at, resolvedBy: by } : item);
  const saved = persist(events, appeals);
  if (saved.ok) {
    const thread = getMessagesState().threads.find((item) => item.refId === appealId);
    if (thread) {
      const verdict = decision === 'accepted' ? 'Apellyatsiya qabul qilindi.' : 'Apellyatsiya rad etildi.';
      postMessage(thread.id, { side: 'staff', name: by, roleLabel: 'Administratsiya' }, text ? `${verdict} ${text}` : verdict);
      setThreadStatus(thread.id, 'closed');
    }
  }
  return saved;
}

/** Yakunlangan tadbirlarda qatnashgan o'qituvchining KPI yozuvlari. */
export function eventKpiEntries(events: TeacherEvent[], teacherId: number): KpiEntry[] {
  const entries: KpiEntry[] = [];
  for (const event of events) {
    if (event.status !== 'completed' || !event.completedAt) continue;
    for (const role of event.roles) {
      const mine = role.assignments.find((item) => item.teacherId === teacherId && item.attended);
      if (!mine) continue;
      entries.push({
        id: `${event.id}-${role.id}-${teacherId}`,
        resultId: event.id,
        teacherId,
        points: role.kpi,
        kind: 'earn',
        source: 'Tadbirlar',
        title: `Tadbir: ${event.title}`,
        detail: `Rol: ${role.name} · ${event.date}`,
        at: mine.restoredAt && mine.restoredAt > event.completedAt ? mine.restoredAt : event.completedAt,
      });
    }
  }
  return entries;
}
