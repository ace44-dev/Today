/**
 * Xabarlar, apellyatsiya va yuridik murojaatlar — namuna (mock) saqlash (`localStorage`).
 * Har murojaat — alohida suhbat (thread). API ulanganda faqat shu fayl almashtiriladi.
 *
 * Tomonlar: `teacher` (o'qituvchi) va `staff` (admin/menejer yoki yurist).
 * Kim ko'radi: `general` va `appeal` — admin/menejer; `legal` — yurist (admin ham ko'radi).
 * O'quvchi ↔ o'qituvchi yozishmasi o'quvchi ilovasi serverga ulangach qo'shiladi.
 */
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
type State = { threads: Thread[] };

const STORAGE_KEY = 'today_messages_mock_v1';

function load(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (Array.isArray(parsed.threads)) return parsed;
    }
  } catch { /* buzilgan yozuv — bo'sh holatdan boshlaymiz */ }
  return { threads: [] };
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

export const getMessagesState = () => state;
export const subscribeMessages = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function persist(threads: Thread[]): ActionResult {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ threads }));
  } catch {
    return { ok: false, error: 'Brauzer xotirasi to‘ldi.' };
  }
  state = { threads };
  emit();
  return { ok: true };
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export type Author = { side: ThreadSide; name: string; roleLabel: string };

export function createThread(input: { kind: ThreadKind; subject: string; text: string; teacherId: number; teacherName: string; refId?: string; author: Author }): ActionResult & { threadId?: string } {
  const subject = input.subject.trim();
  const text = input.text.trim();
  if (subject.length < 3) return { ok: false, error: 'Mavzuni kiriting.' };
  if (text.length < 5) return { ok: false, error: 'Xabar matnini yozing.' };
  const at = new Date().toISOString();
  const thread: Thread = {
    id: newId('thr'), kind: input.kind, subject, teacherId: input.teacherId, teacherName: input.teacherName,
    status: 'open', refId: input.refId ?? null, createdAt: at, updatedAt: at,
    teacherSeenAt: at, staffSeenAt: input.author.side === 'staff' ? at : '',
    messages: [{ id: newId('msg'), side: input.author.side, authorName: input.author.name, authorRoleLabel: input.author.roleLabel, text, at }],
  };
  const result = persist([thread, ...state.threads]);
  return result.ok ? { ok: true, threadId: thread.id } : result;
}

export function postMessage(threadId: string, author: Author, textRaw: string): ActionResult {
  const text = textRaw.trim();
  if (!text) return { ok: false, error: 'Xabar bo‘sh bo‘lmasligi kerak.' };
  const thread = state.threads.find((item) => item.id === threadId);
  if (!thread) return { ok: false, error: 'Suhbat topilmadi.' };
  const at = new Date().toISOString();
  const message: ThreadMessage = { id: newId('msg'), side: author.side, authorName: author.name, authorRoleLabel: author.roleLabel, text, at };
  return persist(state.threads.map((item) => item.id !== threadId ? item : {
    ...item, messages: [...item.messages, message], updatedAt: at, status: 'open',
    teacherSeenAt: author.side === 'teacher' ? at : item.teacherSeenAt,
    staffSeenAt: author.side === 'staff' ? at : item.staffSeenAt,
  }));
}

export function setThreadStatus(threadId: string, status: 'open' | 'closed'): ActionResult {
  if (!state.threads.some((item) => item.id === threadId)) return { ok: false, error: 'Suhbat topilmadi.' };
  return persist(state.threads.map((item) => item.id === threadId ? { ...item, status, updatedAt: new Date().toISOString() } : item));
}

export function markSeen(threadId: string, side: ThreadSide): void {
  const thread = state.threads.find((item) => item.id === threadId);
  if (!thread || unreadCount(thread, side) === 0) return;
  const at = new Date().toISOString();
  persist(state.threads.map((item) => item.id !== threadId ? item : { ...item, [side === 'teacher' ? 'teacherSeenAt' : 'staffSeenAt']: at }));
}

/** Shu tomon uchun o'qilmagan (qarshi tomon yozgan) xabarlar soni. */
export function unreadCount(thread: Thread, side: ThreadSide): number {
  const seen = side === 'teacher' ? thread.teacherSeenAt : thread.staffSeenAt;
  return thread.messages.filter((message) => message.side !== side && message.at > seen).length;
}
