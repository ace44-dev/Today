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

/* ---------- Demo (mock) suhbatlar: chat haqiqiydek ko'rinishi uchun ---------- */

const SEED_FLAG = 'today_messages_seeded_v1';
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
type SeedLine = { side: ThreadSide; minutesAgo: number; text: string };
type SeedThread = { kind: ThreadKind; subject: string; status?: 'open' | 'closed'; refId?: string; unread?: boolean; lines: SeedLine[] };

const STAFF_AUTHOR = { general: { name: 'Dilnoza Karimova', role: 'Menejer' }, appeal: { name: 'Dilnoza Karimova', role: 'Menejer' }, legal: { name: 'Jasur Yuristov', role: 'Yurist' } } as const;

const SEED_THREADS: SeedThread[] = [
  { kind: 'general', subject: 'Dars jadvalini o‘zgartirish', lines: [
    { side: 'teacher', minutesAgo: 60 * 26, text: 'Assalomu alaykum. Payshanba kuni 18:00 dagi guruhimni 19:00 ga ko‘chirsam bo‘ladimi?' },
    { side: 'staff', minutesAgo: 60 * 25, text: 'Vaalaykum assalom. Xona band emasligini tekshirib ko‘ray, yarim soatda javob beraman.' },
    { side: 'staff', minutesAgo: 60 * 24, text: 'Tekshirdim, 19:00 da 3-xona bo‘sh. Ko‘chirishga ruxsat berildi, guruhga o‘zingiz xabar bering.' },
    { side: 'teacher', minutesAgo: 60 * 23, text: 'Rahmat! Hozir o‘quvchilarga yozaman.' },
  ] },
  { kind: 'appeal', subject: 'IELTS 7-guruh natijasiga apellyatsiya', refId: 'demo-appeal', lines: [
    { side: 'teacher', minutesAgo: 60 * 5, text: 'Writing bo‘yicha 6.0 bahosiga rozi emasman: Task 2 da mezonlar to‘liq bajarilgan edi.' },
    { side: 'staff', minutesAgo: 60 * 4, text: 'Apellyatsiya qabul qilindi. Ikkinchi examiner qayta tekshiradi, natija ertaga ma’lum bo‘ladi.' },
    { side: 'staff', minutesAgo: 25, text: 'Qayta tekshiruv tugadi: baho 6.5 ga o‘zgartirildi. Natijalar bo‘limida ko‘rishingiz mumkin.', },
  ], unread: true },
  { kind: 'legal', subject: 'O‘quvchi qarzi bo‘yicha shartnoma savoli', lines: [
    { side: 'teacher', minutesAgo: 60 * 48, text: 'Bir o‘quvchi ota-onasi kurs pulini qaytarishni talab qilyapti. Shartnomada qaytarish bandi bormi?' },
    { side: 'staff', minutesAgo: 60 * 47, text: 'Shartnomaning 4.2-bandiga ko‘ra, 3 ta darsdan keyin to‘lov qaytarilmaydi. Ota-ona qancha dars qatnashgan?' },
    { side: 'teacher', minutesAgo: 60 * 46, text: '5 ta dars. Shuncha qatnashgan.' },
    { side: 'staff', minutesAgo: 60 * 45, text: 'Unda qaytarish mumkin emas. Ota-onaga yozma javob tayyorlab beraman, moliya bo‘limiga ham xabar qilaman.' },
  ], status: 'closed' },
  { kind: 'legal', subject: 'Mehnat shartnomasi nusxasi', lines: [
    { side: 'teacher', minutesAgo: 90, text: 'Assalomu alaykum. Mehnat shartnomamning imzolangan nusxasi kerak edi, bankka topshirishim kerak.' },
    { side: 'teacher', minutesAgo: 88, text: 'Imkon bo‘lsa, bugun-ertaga.' },
  ], unread: true },
  { kind: 'general', subject: 'Yangi o‘quv materiallari', lines: [
    { side: 'staff', minutesAgo: 14, text: 'Yangi oy uchun Speaking savollar to‘plami yuklandi. Iltimos, dushanbagacha ko‘rib chiqing.' },
    { side: 'staff', minutesAgo: 13, text: 'Savol bo‘lsa shu yerga yozing.' },
  ], unread: true },
];

/** Demo suhbatlarni bir marta yaratadi. `teachers` — o'qituvchilar (xodim ko'rinishi uchun bir nechta, o'qituvchi uchun bitta). */
export function seedDemoThreads(teachers: { id: number; name: string }[]): void {
  if (typeof window === 'undefined' || teachers.length === 0) return;
  let seeded: string[] = [];
  try { seeded = JSON.parse(window.localStorage.getItem(SEED_FLAG) ?? '[]') as string[]; } catch { /* qayta boshlaymiz */ }
  const fresh = teachers.filter((teacher) => !seeded.includes(String(teacher.id)));
  if (fresh.length === 0) return;
  const created: Thread[] = [];
  fresh.forEach((teacher, index) => {
    const picks = teachers.length === 1 ? SEED_THREADS : SEED_THREADS.filter((_, i) => (i + index) % 2 === 0 || i === 1);
    picks.forEach((seed, i) => {
      const messages: ThreadMessage[] = seed.lines.map((line, j) => ({
        id: `seed-${teacher.id}-${i}-${j}`, side: line.side,
        authorName: line.side === 'teacher' ? teacher.name : STAFF_AUTHOR[seed.kind].name,
        authorRoleLabel: line.side === 'teacher' ? 'O‘qituvchi' : STAFF_AUTHOR[seed.kind].role,
        text: line.text, at: ago(line.minutesAgo + index * 7),
      }));
      const last = messages[messages.length - 1].at;
      const lastSide = seed.lines[seed.lines.length - 1].side;
      const before = ago(seed.lines[seed.lines.length - 1].minutesAgo + 1 + index * 7);
      created.push({
        id: `seed-thr-${teacher.id}-${i}`, kind: seed.kind, subject: seed.subject, teacherId: teacher.id, teacherName: teacher.name,
        status: seed.status ?? 'open', refId: seed.refId ?? null, createdAt: messages[0].at, updatedAt: last,
        // `unread` — oxirgi xabar qarshi tomon uchun o'qilmagan; aks holda ikki tomon ham hammasini o'qigan.
        teacherSeenAt: seed.unread && lastSide === 'staff' ? before : last, staffSeenAt: seed.unread && lastSide === 'teacher' ? before : last, messages,
      });
    });
  });
  persist([...state.threads, ...created]);
  try { window.localStorage.setItem(SEED_FLAG, JSON.stringify([...seeded, ...fresh.map((t) => String(t.id))])); } catch { /* ahamiyatsiz */ }
}

export const DEMO_TEACHERS = [
  { id: 9001, name: 'Malika Rahimova' }, { id: 9002, name: 'Sardor Tursunov' }, { id: 9003, name: 'Nigora Aliyeva' }, { id: 9004, name: 'Bekzod Ismoilov' },
];
