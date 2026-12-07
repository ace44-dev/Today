/**
 * Yuridik bo'lim: qarzdor bilan ish (undirish bosqichi, to'lov va'dalari, aloqa tarixi) — namuna (mock) saqlash (`localStorage`).
 * Kalit — shikoyat (`LegalCase.id`). API ulanganda faqat shu fayl almashtiriladi.
 */
import type { ActionResult } from '../results/resultsStore';
import { demoCollections } from './legalSeed';

export type Stage = 'reminder' | 'notice' | 'claim' | 'court' | 'settled';
export const STAGES: { id: Stage; label: string }[] = [
  { id: 'reminder', label: 'Eslatma' },
  { id: 'notice', label: 'Ogohlantirish xati' },
  { id: 'claim', label: 'Da‘vo arizasi' },
  { id: 'court', label: 'Sud' },
  { id: 'settled', label: 'Kelishuv' },
];
export const stageLabel = (id: Stage) => STAGES.find((item) => item.id === id)?.label ?? id;

export type Channel = 'call' | 'sms' | 'visit' | 'letter';
export const CHANNELS: { id: Channel; label: string }[] = [
  { id: 'call', label: 'Qo‘ng‘iroq' },
  { id: 'sms', label: 'SMS / Telegram' },
  { id: 'visit', label: 'Uchrashuv' },
  { id: 'letter', label: 'Xat' },
];
export const channelLabel = (id: Channel) => CHANNELS.find((item) => item.id === id)?.label ?? id;

export type PromiseStatus = 'pending' | 'kept' | 'broken';
export type PaymentPromise = { id: string; date: string; amount: number; status: PromiseStatus; createdAt: string };
export type Contact = { id: string; channel: Channel; result: string; authorName: string; at: string };
export type Collection = { stage: Stage; stageAt: string; promises: PaymentPromise[]; contacts: Contact[] };

type State = { byCase: Record<string, Collection> };
const STORAGE_KEY = 'today_legal_collection_mock_v1';

function load(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (parsed.byCase && typeof parsed.byCase === 'object') return parsed;
    }
  } catch { /* buzilgan yozuv — bo'sh holatdan boshlaymiz */ }
  return { byCase: import.meta.env.DEV ? demoCollections() : {} };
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

export const getCollectionState = () => state;
export const subscribeCollection = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const blank = (): Collection => ({ stage: 'reminder', stageAt: new Date().toISOString(), promises: [], contacts: [] });
export const getCollection = (caseId: string): Collection => state.byCase[caseId] ?? blank();

function persist(byCase: Record<string, Collection>): ActionResult {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ byCase }));
  } catch {
    return { ok: false, error: 'Brauzer xotirasi to‘ldi.' };
  }
  state = { byCase };
  emit();
  return { ok: true };
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const update = (caseId: string, change: (item: Collection) => Collection) =>
  persist({ ...state.byCase, [caseId]: change(getCollection(caseId)) });

export const setStage = (caseId: string, stage: Stage) =>
  update(caseId, (item) => item.stage === stage ? item : { ...item, stage, stageAt: new Date().toISOString() });

export function addContact(caseId: string, authorName: string, channel: Channel, resultRaw: string): ActionResult {
  const result = resultRaw.trim();
  if (result.length < 3) return { ok: false, error: 'Aloqa natijasini yozing.' };
  return update(caseId, (item) => ({ ...item, contacts: [{ id: newId('ct'), channel, result, authorName, at: new Date().toISOString() }, ...item.contacts] }));
}

export function addPromise(caseId: string, date: string, amount: number): ActionResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, error: 'Sanani tanlang.' };
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Va‘da summasini kiriting.' };
  return update(caseId, (item) => ({
    ...item,
    promises: [{ id: newId('pr'), date, amount: Math.round(amount), status: 'pending', createdAt: new Date().toISOString() }, ...item.promises],
  }));
}

export const setPromiseStatus = (caseId: string, promiseId: string, status: PromiseStatus) =>
  update(caseId, (item) => ({ ...item, promises: item.promises.map((p) => p.id === promiseId ? { ...p, status } : p) }));

export const todayKey = () => new Date().toISOString().slice(0, 10);
export const isPromiseOverdue = (p: PaymentPromise) => p.status === 'pending' && p.date < todayKey();
