/**
 * Xabarlar, apellyatsiya va yuridik murojaatlar — serverdagi `/messages` API'si.
 * Har murojaat — alohida suhbat (thread). Apellyatsiya suhbatini server o'zi ochadi va yopadi.
 *
 * Tomonlar: `teacher` (o'qituvchi) va `staff` (admin/menejer yoki yurist).
 * Kim ko'radi: `general` va `appeal` — admin/menejer; `legal` — yurist (admin ham ko'radi).
 * O'quvchi ↔ o'qituvchi yozishmasi o'quvchi ilovasi serverga ulangach qo'shiladi.
 */
import { adminApi } from '../services/adminApi';
import type { ActionResult } from '../results/resultsStore';

export type ThreadKind = 'general' | 'appeal' | 'legal';
export const THREAD_KINDS: { id: ThreadKind; label: string }[] = [
  { id: 'general', label: 'Umumiy' },
  { id: 'appeal', label: 'Apellyatsiya' },
  { id: 'legal', label: 'Yuridik' },
];
export const kindLabel = (kind: ThreadKind) => THREAD_KINDS.find((item) => item.id === kind)?.label ?? kind;

export type ThreadSide = 'teacher' | 'staff';
export type ThreadMessage = { id: string; side: ThreadSide; authorName: string; authorRoleLabel: string; text: string; at: string };
export type Thread = {
  id: string;
  kind: ThreadKind;
  subject: string;
  teacherId: number;
  teacherName: string;
  status: 'open' | 'closed';
  /** Bog'langan yozuv (masalan, apellyatsiya id'si). */
  refId: string | null;
  createdAt: string;
  updatedAt: string;
  teacherSeenAt: string;
  staffSeenAt: string;
  messages: ThreadMessage[];
};
type State = { threads: Thread[]; loaded: boolean };

let state: State = { threads: [], loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getMessagesState = () => state;
export const subscribeMessages = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const setThreads = (threads: Thread[]) => {
  state = { threads, loaded: true };
  emit();
};

/** Suhbatlarni serverdan qayta oladi (tarmoq xatosida eskisi qoladi). */
export async function refreshMessages(): Promise<void> {
  try {
    setThreads((await adminApi<{ threads: Thread[] }>('/messages')).threads);
  } catch { /* tarmoq xatosi — oldingi ro'yxat qoladi */ }
}

const failure = (cause: unknown): ActionResult => ({ ok: false, error: cause instanceof Error ? cause.message : 'Amalni bajarib bo‘lmadi.' });

/** Server qaytargan suhbatni do'konda almashtiradi (yo'q bo'lsa — boshiga qo'shadi). */
const upsert = (thread: Thread) => {
  const exists = state.threads.some((item) => item.id === thread.id);
  setThreads(exists ? state.threads.map((item) => item.id === thread.id ? thread : item) : [thread, ...state.threads]);
};

export async function createThread(input: { kind: ThreadKind; subject: string; text: string }): Promise<ActionResult & { threadId?: string }> {
  const subject = input.subject.trim();
  const text = input.text.trim();
  if (subject.length < 3) return { ok: false, error: 'Mavzuni kiriting.' };
  if (text.length < 5) return { ok: false, error: 'Xabar matnini yozing.' };
  try {
    const thread = await adminApi<Thread>('/messages/threads', { method: 'POST', body: JSON.stringify({ kind: input.kind, subject, text }) });
    upsert(thread);
    return { ok: true, threadId: thread.id };
  } catch (cause) {
    return failure(cause);
  }
}

export async function postMessage(threadId: string, textRaw: string): Promise<ActionResult> {
  const text = textRaw.trim();
  if (!text) return { ok: false, error: 'Xabar bo‘sh bo‘lmasligi kerak.' };
  try {
    upsert(await adminApi<Thread>(`/messages/threads/${threadId}/posts`, { method: 'POST', body: JSON.stringify({ text }) }));
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
}

export async function setThreadStatus(threadId: string, status: 'open' | 'closed'): Promise<ActionResult> {
  try {
    upsert(await adminApi<Thread>(`/messages/threads/${threadId}/status`, { method: 'POST', body: JSON.stringify({ status }) }));
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
}

/** Suhbatni shu tomon o'qigan deb belgilaydi (o'qilmaganlar soni nolga tushadi). */
export async function markSeen(threadId: string, side: ThreadSide): Promise<void> {
  const thread = state.threads.find((item) => item.id === threadId);
  if (!thread || unreadCount(thread, side) === 0) return;
  const at = new Date().toISOString();
  // Darhol ko'rsatamiz (kuzatuvchi effekt qayta chaqirilmasin), keyin serverga yozamiz.
  setThreads(state.threads.map((item) => item.id !== threadId ? item : { ...item, [side === 'teacher' ? 'teacherSeenAt' : 'staffSeenAt']: at }));
  try { await adminApi(`/messages/threads/${threadId}/seen`, { method: 'POST' }); } catch { /* keyingi yangilanishda qayta o'qiladi */ }
}

/** Shu tomon uchun o'qilmagan (qarshi tomon yozgan) xabarlar soni. */
export function unreadCount(thread: Thread, side: ThreadSide): number {
  const seen = new Date(side === 'teacher' ? thread.teacherSeenAt : thread.staffSeenAt).getTime();
  return thread.messages.filter((message) => message.side !== side && new Date(message.at).getTime() > seen).length;
}
