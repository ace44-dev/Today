/**
 * Tadbirlar va ulardagi rollar — serverdagi `/events` API'si.
 * Admin/menejer tadbir va rollarni yaratadi; o'qituvchi faol tadbirda bitta
 * rolni band qiladi. KPI tadbir YAKUNLANGANDA, qatnashgan o'qituvchilarga
 * beriladi (hisob-kitob shu yerdagi `eventKpiEntries` da, serverdan kelgan ma'lumot asosida).
 */
import { adminApi } from '../services/adminApi';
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
  imageUrl?: string | null;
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
type State = { events: TeacherEvent[]; appeals: EventAppeal[]; loaded: boolean };

let state: State = { events: [], appeals: [], loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getEventsState = () => state;
export const subscribeEvents = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const setState = (events: TeacherEvent[], appeals: EventAppeal[]) => {
  state = { events, appeals, loaded: true };
  emit();
};

/** Tadbirlar va apellyatsiyalarni serverdan qayta oladi. */
export async function refreshEvents(): Promise<void> {
  try {
    const data = await adminApi<{ events: TeacherEvent[]; appeals: EventAppeal[] }>('/events');
    setState(data.events, data.appeals);
  } catch {
    /* tarmoq xatosi — oldingi ro'yxat qoladi */
  }
}

const failure = (cause: unknown): ActionResult => ({ ok: false, error: cause instanceof Error ? cause.message : 'Amalni bajarib bo‘lmadi.' });

/** Tadbir ustidagi amal: server yangilangan tadbirni qaytaradi va do'konda almashtiriladi. */
async function eventAction(path: string, method: 'POST' | 'PATCH', body?: unknown): Promise<ActionResult> {
  try {
    const updated = await adminApi<TeacherEvent>(`/events${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const exists = state.events.some((event) => event.id === updated.id);
    setState(exists ? state.events.map((event) => event.id === updated.id ? updated : event) : [updated, ...state.events], state.appeals);
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
}

export type NewEventInput = {
  title: string;
  description: string;
  date: string;
  time: string;
  place: string;
  imageUrl?: string;
  roles: { name: string; kpi: number; slots: number }[];
};

export function createEvent(input: NewEventInput): Promise<ActionResult> {
  const title = input.title.trim();
  if (title.length < 3) return Promise.resolve({ ok: false, error: 'Tadbir nomini kiriting.' });
  if (!input.date) return Promise.resolve({ ok: false, error: 'Tadbir sanasini kiriting.' });
  const roles = input.roles.filter((role) => role.name.trim());
  if (roles.length === 0) return Promise.resolve({ ok: false, error: 'Kamida bitta rol qo‘shing.' });
  if (roles.some((role) => !(role.kpi > 0) || !(role.slots >= 1))) return Promise.resolve({ ok: false, error: 'Har bir rol uchun KPI va o‘rinlar soni 0 dan katta bo‘lishi kerak.' });
  const names = roles.map((role) => role.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) return Promise.resolve({ ok: false, error: 'Rol nomlari takrorlanmasligi kerak.' });
  return eventAction('', 'POST', {
    title, description: input.description.trim(), date: input.date, time: input.time, place: input.place.trim(),
    ...(input.imageUrl ? { imageUrl: input.imageUrl } : {}),
    roles: roles.map((role) => ({ name: role.name.trim(), kpi: Math.round(role.kpi), slots: Math.round(role.slots) })),
  });
}

/** O'qituvchi tadbirda bitta rolni band qiladi (har tadbirda faqat bitta rol). */
export const takeRole = (eventId: string, roleId: string) => eventAction(`/${eventId}/roles/${roleId}/take`, 'POST');

export const releaseRole = (eventId: string) => eventAction(`/${eventId}/release`, 'POST');

/** Admin: o'qituvchi tadbirga kelmagan bo'lsa, KPI berilmasligi uchun belgilaydi. */
export const setAttendance = (eventId: string, roleId: string, teacherId: number, attended: boolean) =>
  eventAction(`/${eventId}/attendance`, 'PATCH', { roleId: Number(roleId), teacherId, attended });

export const completeEvent = (eventId: string) => eventAction(`/${eventId}/complete`, 'POST');

export const cancelEvent = (eventId: string) => eventAction(`/${eventId}/cancel`, 'POST');

/** O'qituvchi o'zi rol band qilgan tadbir bo'yicha nomuvofiqlik haqida apellyatsiya yuboradi. */
export async function fileAppeal(eventId: string, teacherId: number, teacherName: string, kind: AppealKind, reason: string): Promise<ActionResult> {
  const text = reason.trim();
  if (text.length < 10) return { ok: false, error: 'Nomuvofiqlikni batafsilroq yozing (kamida 10 belgi).' };
  try {
    const appeal = await adminApi<EventAppeal>(`/events/${eventId}/appeals`, { method: 'POST', body: JSON.stringify({ kind, reason: text }) });
    setState(state.events, [appeal, ...state.appeals]);
    const event = state.events.find((item) => item.id === eventId);
    // Apellyatsiya xabarlar bo'limida ham suhbat sifatida ochiladi (xabarlar hozircha namuna rejimida).
    createThread({
      kind: 'appeal', subject: `Apellyatsiya: ${event?.title ?? 'tadbir'}`, text, refId: appeal.id, teacherId, teacherName,
      author: { side: 'teacher', name: teacherName, roleLabel: 'O‘qituvchi' },
    });
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
}

/** Admin apellyatsiyani ko'rib chiqadi. Qabul qilinsa va sabab "kelmadi" bo'lsa, qatnashish tiklanadi (KPI beriladi). */
export async function resolveAppeal(appealId: string, decision: 'accepted' | 'rejected', response: string): Promise<ActionResult> {
  const text = response.trim();
  if (decision === 'rejected' && text.length < 5) return { ok: false, error: 'Rad etish sababini yozing.' };
  try {
    const appeal = await adminApi<EventAppeal>(`/events/appeals/${appealId}/resolve`, { method: 'POST', body: JSON.stringify({ decision, response: text }) });
    setState(state.events, state.appeals.map((item) => item.id === appeal.id ? appeal : item));
    await refreshEvents(); // qatnashish tiklangan bo'lishi mumkin
    const thread = getMessagesState().threads.find((item) => item.refId === appealId);
    if (thread) {
      const verdict = decision === 'accepted' ? 'Apellyatsiya qabul qilindi.' : 'Apellyatsiya rad etildi.';
      postMessage(thread.id, { side: 'staff', name: appeal.resolvedBy ?? 'Administratsiya', roleLabel: 'Administratsiya' }, text ? `${verdict} ${text}` : verdict);
      setThreadStatus(thread.id, 'closed');
    }
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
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
