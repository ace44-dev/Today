/**
 * Yuridik bo'lim: qarzdor bilan ish (undirish bosqichi, to'lov va'dalari, aloqa tarixi).
 * Ma'lumot shikoyatning o'zida (`LegalCase.collection`) serverdan keladi; bu modul uni
 * shikoyat id'si bo'yicha ko'rsatadi va amallarni serverga yuboradi.
 */
import type { ActionResult } from '../results/resultsStore';
import { getLegalState, legalAction, subscribeLegal } from './legalStore';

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

// useSyncExternalStore barqaror havola talab qiladi: shikoyatlar ro'yxati o'zgargandagina qayta hisoblanadi.
let cachedFrom: unknown = null;
let cached: State = { byCase: {} };
export const getCollectionState = (): State => {
  const { cases } = getLegalState();
  if (cachedFrom !== cases) {
    cachedFrom = cases;
    cached = { byCase: Object.fromEntries(cases.map((item) => [item.id, item.collection])) };
  }
  return cached;
};
export const subscribeCollection = subscribeLegal;

const blank = (): Collection => ({ stage: 'reminder', stageAt: new Date().toISOString(), promises: [], contacts: [] });
export const getCollection = (caseId: string): Collection => getCollectionState().byCase[caseId] ?? blank();

export const setStage = (caseId: string, stage: Stage): Promise<ActionResult> => legalAction(`/${caseId}/stage`, 'PATCH', { stage });

export function addContact(caseId: string, channel: Channel, resultRaw: string): Promise<ActionResult> {
  const result = resultRaw.trim();
  if (result.length < 3) return Promise.resolve({ ok: false, error: 'Aloqa natijasini yozing.' });
  return legalAction(`/${caseId}/contacts`, 'POST', { channel, result });
}

export function addPromise(caseId: string, date: string, amount: number): Promise<ActionResult> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return Promise.resolve({ ok: false, error: 'Sanani tanlang.' });
  if (!Number.isFinite(amount) || amount <= 0) return Promise.resolve({ ok: false, error: 'Va‘da summasini kiriting.' });
  return legalAction(`/${caseId}/promises`, 'POST', { date, amount: Math.round(amount) });
}

export const setPromiseStatus = (caseId: string, promiseId: string, status: PromiseStatus): Promise<ActionResult> =>
  legalAction(`/${caseId}/promises/${promiseId}`, 'PATCH', { status });

export const todayKey = () => new Date().toISOString().slice(0, 10);
export const isPromiseOverdue = (p: PaymentPromise) => p.status === 'pending' && p.date < todayKey();
