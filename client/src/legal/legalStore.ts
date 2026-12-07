/**
 * Yuridik bo'lim: boshqa bo'limlardan (asosan moliya) kelgan shikoyatlar — namuna (mock) saqlash (`localStorage`).
 * Yurist shikoyatni ishga oladi, izoh yozadi, hal qiladi va bonus oladi.
 * API ulanganda faqat shu fayl almashtiriladi.
 */
import type { ActionResult } from '../results/resultsStore';
import { demoCases } from './legalSeed';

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
};

/** Bonus qoidasi: undirilgan summaning foizi, lekin kamida minimum. Hal bo'lmasa — bonus yo'q. */
export const BONUS_PERCENT = 5;
export const BONUS_MIN = 30_000;
export const calcBonus = (recoveredAmount: number) => Math.max(BONUS_MIN, Math.round((recoveredAmount * BONUS_PERCENT) / 100));

export const categoryLabel = (id: CaseCategory) => CATEGORIES.find((item) => item.id === id)?.label ?? id;
export const sourceLabel = (id: CaseSource) => SOURCES.find((item) => item.id === id)?.label ?? id;
export const statusLabel = (id: CaseStatus) => STATUSES.find((item) => item.id === id)?.label ?? id;
export const outcomeLabel = (id: CaseOutcome | null) => OUTCOMES.find((item) => item.id === id)?.label ?? '—';

type State = { cases: LegalCase[] };
const STORAGE_KEY = 'today_legal_cases_mock_v1';

function load(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (Array.isArray(parsed.cases)) return parsed;
    }
  } catch { /* buzilgan yozuv — bo'sh holatdan boshlaymiz */ }
  /* Faqat dev: saqlangan ma'lumot bo'lmasa, namuna (demo) shikoyatlar bilan boshlaymiz. */
  return { cases: import.meta.env.DEV ? demoCases(calcBonus) : [] };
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

export const getLegalState = () => state;
export const subscribeLegal = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function persist(cases: LegalCase[]): ActionResult {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cases }));
  } catch {
    return { ok: false, error: 'Brauzer xotirasi to‘ldi.' };
  }
  state = { cases };
  emit();
  return { ok: true };
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const patch = (id: string, change: (item: LegalCase, at: string) => LegalCase): ActionResult => {
  if (!state.cases.some((item) => item.id === id)) return { ok: false, error: 'Shikoyat topilmadi.' };
  const at = new Date().toISOString();
  return persist(state.cases.map((item) => item.id === id ? { ...change(item, at), updatedAt: at } : item));
};

export type NewCaseInput = {
  source: CaseSource; category: CaseCategory; priority: Priority; title: string; description: string;
  studentId?: string | null; studentName: string; groupName: string; amount: number; createdByName: string;
};

export function createCase(input: NewCaseInput): ActionResult {
  const title = input.title.trim();
  const studentName = input.studentName.trim();
  if (title.length < 3) return { ok: false, error: 'Sarlavhani kiriting.' };
  if (!studentName) return { ok: false, error: 'O‘quvchi ismini kiriting.' };
  if (!Number.isFinite(input.amount) || input.amount < 0) return { ok: false, error: 'Summa noto‘g‘ri.' };
  if (input.studentId && state.cases.some((item) => item.studentId === input.studentId && item.category === input.category && (item.status === 'new' || item.status === 'in_progress'))) {
    return { ok: false, error: 'Bu o‘quvchi bo‘yicha ochiq shikoyat allaqachon yuborilgan.' };
  }
  const at = new Date().toISOString();
  const created: LegalCase = {
    id: newId('case'), source: input.source, category: input.category, priority: input.priority, title,
    description: input.description.trim(), studentId: input.studentId ?? null, studentName, groupName: input.groupName.trim(),
    amount: Math.round(input.amount), status: 'new', createdByName: input.createdByName, createdAt: at, updatedAt: at,
    assigneeName: null, notes: [], outcome: null, recoveredAmount: 0, resolvedAt: null, bonus: 0, bonusPaidAt: null,
  };
  return persist([created, ...state.cases]);
}

export const hasOpenCase = (studentId: string) => state.cases.some((item) => item.studentId === studentId && (item.status === 'new' || item.status === 'in_progress'));

export const takeCase = (id: string, yuristName: string) => patch(id, (item) => ({ ...item, status: 'in_progress', assigneeName: item.assigneeName ?? yuristName }));

export function addNote(id: string, authorName: string, textRaw: string): ActionResult {
  const text = textRaw.trim();
  if (!text) return { ok: false, error: 'Izoh bo‘sh bo‘lmasligi kerak.' };
  return patch(id, (item, at) => ({ ...item, notes: [...item.notes, { id: newId('note'), authorName, text, at }] }));
}

export function resolveCase(id: string, yuristName: string, input: { outcome: CaseOutcome; recoveredAmount: number; note: string }): ActionResult {
  if (!Number.isFinite(input.recoveredAmount) || input.recoveredAmount < 0) return { ok: false, error: 'Undirilgan summa noto‘g‘ri.' };
  if (input.outcome !== 'withdrawn' && input.recoveredAmount <= 0) return { ok: false, error: 'Undirilgan yoki kelishilgan summani kiriting.' };
  const note = input.note.trim();
  return patch(id, (item, at) => ({
    ...item, status: 'resolved', assigneeName: item.assigneeName ?? yuristName, outcome: input.outcome,
    recoveredAmount: Math.round(input.recoveredAmount), resolvedAt: at, bonus: calcBonus(input.recoveredAmount || item.amount),
    notes: note ? [...item.notes, { id: newId('note'), authorName: yuristName, text: `Hal qilindi: ${note}`, at }] : item.notes,
  }));
}

export function failCase(id: string, yuristName: string, reasonRaw: string): ActionResult {
  const reason = reasonRaw.trim();
  if (reason.length < 3) return { ok: false, error: 'Sababini yozing.' };
  return patch(id, (item, at) => ({
    ...item, status: 'failed', assigneeName: item.assigneeName ?? yuristName, resolvedAt: at, bonus: 0,
    notes: [...item.notes, { id: newId('note'), authorName: yuristName, text: `Hal bo‘lmadi: ${reason}`, at }],
  }));
}

export const reopenCase = (id: string) => patch(id, (item) => item.bonusPaidAt ? item : { ...item, status: 'in_progress', outcome: null, recoveredAmount: 0, resolvedAt: null, bonus: 0 });

export const markBonusPaid = (id: string) => patch(id, (item, at) => item.status === 'resolved' && item.bonus > 0 ? { ...item, bonusPaidAt: at } : item);
