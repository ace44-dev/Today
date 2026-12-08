/**
 * Yuridik bo'lim: boshqa bo'limlardan (asosan moliya) kelgan shikoyatlar — serverdagi `/legal/cases` API'si.
 * Yurist shikoyatni ishga oladi, izoh yozadi, hal qiladi va bonus oladi. Bonus summasini server hisoblaydi.
 * Do'kon xotirada nusxa saqlaydi; har amaldan keyin serverning yangi javobi bilan almashtiriladi.
 */
import { adminApi } from '../services/adminApi';
import type { ActionResult } from '../results/resultsStore';
import type { Collection } from './collectionStore';

export type CaseSource = 'finance' | 'academic' | 'other';
export const SOURCES: { id: CaseSource; label: string }[] = [
  { id: 'finance', label: 'Moliya bo‘limi' },
  { id: 'academic', label: 'O‘quv bo‘limi' },
  { id: 'other', label: 'Boshqa' },
];

export type CaseCategory = 'debt' | 'refusal' | 'contract' | 'other';
export const CATEGORIES: { id: CaseCategory; label: string }[] = [
  { id: 'debt', label: 'Kurs to‘lovi qarzi' },
  { id: 'refusal', label: 'To‘lashdan bosh tortish' },
  { id: 'contract', label: 'Shartnoma nizosi' },
  { id: 'other', label: 'Boshqa' },
];

export type CaseStatus = 'new' | 'in_progress' | 'resolved' | 'failed';
export const STATUSES: { id: CaseStatus; label: string }[] = [
  { id: 'new', label: 'Yangi' },
  { id: 'in_progress', label: 'Ishda' },
  { id: 'resolved', label: 'Hal qilindi' },
  { id: 'failed', label: 'Hal bo‘lmadi' },
];

export type CaseOutcome = 'paid' | 'plan' | 'withdrawn';
export const OUTCOMES: { id: CaseOutcome; label: string }[] = [
  { id: 'paid', label: 'To‘liq to‘landi' },
  { id: 'plan', label: 'Bo‘lib to‘lash kelishuvi' },
  { id: 'withdrawn', label: 'Kursdan chiqdi, qarz yopildi' },
];

export type Priority = 'normal' | 'high';
export type CaseAttachment = { id: string; url: string; name: string; authorName: string; at: string };

export type CaseNote = { id: string; authorName: string; text: string; at: string };
export type LegalCase = {
  id: string;
  source: CaseSource;
  category: CaseCategory;
  priority: Priority;
  title: string;
  description: string;
  studentId: string | null;
  studentName: string;
  groupName: string;
  /** Qarz summasi (so'm). */
  amount: number;
  status: CaseStatus;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  assigneeName: string | null;
  notes: CaseNote[];
  outcome: CaseOutcome | null;
  /** Hal qilish natijasida undirilgan/yopilgan summa. */
  recoveredAmount: number;
  resolvedAt: string | null;
  bonus: number;
  bonusPaidAt: string | null;
  attachments: CaseAttachment[];
  /** Undirish bosqichi, to'lov va'dalari va aloqa tarixi. */
  collection: Collection;
};

/** Bonus qoidasi: undirilgan summaning foizi, lekin kamida minimum. Hal bo'lmasa — bonus yo'q. */
export const BONUS_PERCENT = 5;
export const BONUS_MIN = 30_000;
export const calcBonus = (recoveredAmount: number) => Math.max(BONUS_MIN, Math.round((recoveredAmount * BONUS_PERCENT) / 100));

export const categoryLabel = (id: CaseCategory) => CATEGORIES.find((item) => item.id === id)?.label ?? id;
export const sourceLabel = (id: CaseSource) => SOURCES.find((item) => item.id === id)?.label ?? id;
export const statusLabel = (id: CaseStatus) => STATUSES.find((item) => item.id === id)?.label ?? id;
export const outcomeLabel = (id: CaseOutcome | null) => OUTCOMES.find((item) => item.id === id)?.label ?? '—';

type State = { cases: LegalCase[]; loaded: boolean };
let state: State = { cases: [], loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getLegalState = () => state;
export const subscribeLegal = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const setCases = (cases: LegalCase[]) => {
  state = { cases, loaded: true };
  emit();
};

/** Ro'yxatni serverdan qayta oladi (sahifa ochilganda va oynaga qaytilganda chaqiriladi). */
export async function refreshLegal(): Promise<void> {
  try {
    setCases(await adminApi<LegalCase[]>('/legal/cases'));
  } catch {
    /* tarmoq xatosi — oldingi ro'yxat qoladi */
  }
}

/** Serverga amal yuboradi; muvaffaqiyatda o'zgargan shikoyat do'konda yangilanadi, xatoda xabar qaytariladi. */
export async function legalAction(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<ActionResult> {
  try {
    const updated = await adminApi<LegalCase>(`/legal/cases${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const exists = state.cases.some((item) => item.id === updated.id);
    setCases(exists ? state.cases.map((item) => (item.id === updated.id ? updated : item)) : [updated, ...state.cases]);
    return { ok: true };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'Amalni bajarib bo‘lmadi.' };
  }
}

export type NewCaseInput = {
  source: CaseSource; category: CaseCategory; priority: Priority; title: string; description: string;
  studentId?: string | null; studentName: string; groupName: string; amount: number;
};

export function createCase(input: NewCaseInput): Promise<ActionResult> {
  const title = input.title.trim();
  if (title.length < 3) return Promise.resolve({ ok: false, error: 'Sarlavhani kiriting.' });
  if (!input.studentName.trim()) return Promise.resolve({ ok: false, error: 'O‘quvchi ismini kiriting.' });
  if (!Number.isFinite(input.amount) || input.amount < 0) return Promise.resolve({ ok: false, error: 'Summa noto‘g‘ri.' });
  const { studentId, ...rest } = input;
  return legalAction('', 'POST', { ...rest, title, amount: Math.round(input.amount), ...(studentId ? { studentId } : {}) });
}

export const hasOpenCase = (studentId: string) => state.cases.some((item) => item.studentId === studentId && (item.status === 'new' || item.status === 'in_progress'));

export const takeCase = (id: string) => legalAction(`/${id}/take`, 'POST');
export const addNote = (id: string, text: string) => legalAction(`/${id}/notes`, 'POST', { text });
export const resolveCase = (id: string, input: { outcome: CaseOutcome; recoveredAmount: number; note: string }) =>
  legalAction(`/${id}/resolve`, 'POST', { outcome: input.outcome, recoveredAmount: Math.round(input.recoveredAmount), note: input.note });
export const failCase = (id: string, reason: string) => legalAction(`/${id}/fail`, 'POST', { reason });
export const reopenCase = (id: string) => legalAction(`/${id}/reopen`, 'POST');
export const markBonusPaid = (id: string) => legalAction(`/${id}/bonus-paid`, 'POST');
export const addAttachment = (id: string, url: string, name: string) => legalAction(`/${id}/attachments`, 'POST', { url, name });
export const removeAttachment = (id: string, attachmentId: string) => legalAction(`/${id}/attachments/${attachmentId}`, 'DELETE');
