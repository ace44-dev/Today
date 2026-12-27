const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export type PartnerStage = 'new' | 'contacting' | 'rejected' | 'visited' | 'enrolled' | 'paid';
export type PartnerMe = {
  fullName: string; link: string; reward: number;
  wallet: { earned: number; paid: number; balance: number };
  funnel: { leads: number; visited: number; registered: number };
};
export type PartnerLead = { id: number; name: string; birthDate: string | null; createdAt: string; stage: PartnerStage; reward: number | null; rewardPaid: boolean };
export type PartnerChild = { firstName: string; lastName: string; birthDate: string; course: string };
export type PartnerLeadInput = { phone: string; extraPhone?: string; parentName?: string; note?: string; children: PartnerChild[] };

export class PartnerApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

/** Har so'rov Telegram imzolagan initData bilan: server hamkorni Telegram id orqali topadi. */
async function request<T>(path: string, initData: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'X-Telegram-Init-Data': initData, ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(init.headers ?? {}) },
  });
  const payload = await response.json().catch(() => ({})) as T & { message?: string | string[] };
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new PartnerApiError(message || 'Sörov bajarilmadi. Qayta urinib köring.', response.status);
  }
  return payload;
}

export const partnerMe = (initData: string) => request<PartnerMe>('/telegram/partner/me', initData);
export const partnerLeads = (initData: string) => request<PartnerLead[]>('/telegram/partner/leads', initData);
export const addPartnerLeads = (initData: string, input: PartnerLeadInput) =>
  request<{ ok: true; count: number }>('/telegram/partner/leads', initData, { method: 'POST', body: JSON.stringify(input) });
