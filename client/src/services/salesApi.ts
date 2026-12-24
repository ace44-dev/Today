import { adminApi } from "./adminApi";
const API_BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

export type LeadStatus = "new" | "no_answer" | "callback" | "interested" | "visit_planned" | "enrolled" | "rejected";
export type CallResult = "no_answer" | "callback" | "interested" | "visit_planned" | "rejected" | "note";
export type CampaignChannel = "instagram" | "telegram" | "facebook" | "youtube" | "other";

export interface Lead {
  id: number; source: "site" | "campaign" | "manual"; campaignId: number | null; campaignName: string | null; campaignChannel: CampaignChannel | null;
  familyId: number | null; firstName: string; lastName: string; birthDate: string | null; phone: string; parentName: string | null;
  course: string | null; note: string | null; status: LeadStatus; callbackAt: string | null; assigneeId: number | null; assigneeName: string | null;
  studentId: string | null; studentName: string | null; matchedAt: string | null; createdAt: string; updatedAt: string; calls: number;
  sameBirthLeadId: number | null; sameBirthLeadName: string | null; sameBirthTwin: boolean | null; sameBirthCount: number;
}
export interface LeadCall { id: number; result: CallResult; note: string | null; callbackAt: string | null; at: string; userName: string | null }
export interface LeadDetail {
  lead: Lead; calls: LeadCall[];
  family: { id: number; name: string; birthDate: string | null; status: LeadStatus }[];
  sameBirth: { id: number; name: string; phone: string; status: LeadStatus; createdAt: string; twin: boolean }[];
}
export interface LeadStats { new: number; due: number; monthLeads: number; monthEnrolled: number; myMonthEnrolled: number; myMonthKpi: number }
export interface LeadList { items: Lead[]; stats: LeadStats; kpiRule: { amount: number; active: boolean } | null; canLink: boolean }
export interface Campaign { id: number; name: string; slug: string; channel: CampaignChannel; course: string | null; isActive: boolean; createdAt: string; leads: number; enrolled: number }
export interface ChildInput { firstName: string; lastName: string; birthDate: string; course: string }
export interface LeadInput { phone: string; parentName?: string; campaign?: string; note?: string; children: ChildInput[] }

export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: "Yangi, hali qöng‘iroq qilinmagan", no_answer: "Javob bermadi", callback: "Qayta qöng‘iroq qilinadi", interested: "Qiziqdi",
  visit_planned: "Markazga keliş belgilandi", enrolled: "Öquvçi böldi", rejected: "Rad etdi",
};
export const STATUS_SHORT: Record<LeadStatus, string> = {
  new: "Yangi", no_answer: "Javob bermadi", callback: "Qayta qöng‘iroq", interested: "Qiziqdi", visit_planned: "Keliş belgilandi", enrolled: "Öquvçi böldi", rejected: "Rad etdi",
};
export const STATUS_TONE: Record<LeadStatus, string> = {
  new: "bg-sky-100 text-sky-800", no_answer: "bg-gray-100 text-gray-700", callback: "bg-amber-100 text-amber-800", interested: "bg-violet-100 text-violet-800",
  visit_planned: "bg-indigo-100 text-indigo-800", enrolled: "bg-emerald-100 text-emerald-800", rejected: "bg-rose-100 text-rose-700",
};
export const RESULT_LABEL: Record<CallResult, string> = {
  no_answer: "Javob bermadi", callback: "Keyinroq qöng‘iroq qiliş kerak", interested: "Qiziqdi, öylab köradi", visit_planned: "Markazga keliş vaqti kelişildi",
  rejected: "Rad etdi (kerak emas)", note: "Faqat izoh",
};
export const CHANNEL_LABEL: Record<CampaignChannel, string> = { instagram: "Instagram", telegram: "Telegram", facebook: "Facebook", youtube: "YouTube", other: "Boşqa" };
export const SOURCE_LABEL: Record<Lead["source"], string> = { site: "Sayt", campaign: "Reklama havolasi", manual: "Qölda kiritilgan" };

export const getLeads = (filter: { status?: string; mine?: boolean; q?: string; due?: boolean }) => {
  const params = new URLSearchParams();
  if (filter.status) params.set("status", filter.status);
  if (filter.mine) params.set("mine", "1");
  if (filter.due) params.set("due", "1");
  if (filter.q) params.set("q", filter.q);
  return adminApi<LeadList>(`/sales/leads?${params}`);
};
export const getLead = (id: number) => adminApi<LeadDetail>(`/sales/leads/${id}`);
export const addLeadCall = (id: number, input: { result: CallResult; note?: string; callbackAt?: string }) =>
  adminApi<{ ok: true }>(`/sales/leads/${id}/calls`, { method: "POST", body: JSON.stringify(input) });
export const createManualLead = (input: LeadInput) => adminApi<{ ok: true; count: number }>("/sales/leads", { method: "POST", body: JSON.stringify(input) });
export const assignLead = (id: number, assigneeId: number | null) => adminApi<{ ok: true }>(`/sales/leads/${id}/assign`, { method: "PATCH", body: JSON.stringify({ assigneeId }) });
export const getSalesStaff = () => adminApi<{ id: number; fullName: string }[]>("/sales/staff");
export const getCampaigns = () => adminApi<Campaign[]>("/sales/campaigns");
export const createCampaign = (input: { name: string; channel: CampaignChannel; course?: string }) =>
  adminApi<{ id: number; slug: string }>("/sales/campaigns", { method: "POST", body: JSON.stringify(input) });
export const setCampaignActive = (id: number, isActive: boolean) => adminApi<{ ok: true }>(`/sales/campaigns/${id}`, { method: "PATCH", body: JSON.stringify({ isActive }) });
export const getLinkCandidates = (id: number) =>
  adminApi<{ id: string; fullName: string; phone: string | null; createdAt: string; filialName: string | null }[]>(`/sales/link/${id}/candidates`);
export const linkLead = (id: number, studentId: string) => adminApi<{ ok: true }>(`/sales/link/${id}`, { method: "POST", body: JSON.stringify({ studentId }) });

async function publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message = Array.isArray(payload?.message) ? payload.message.join(" ") : payload?.message;
    throw new Error(response.status === 429 ? "Juda köp urinish. Bir daqiqadan keyin qayta yuboring." : message || "Ariza yuborilmadi.");
  }
  return response.json() as Promise<T>;
}
export const submitLead = (input: LeadInput) => publicRequest<{ ok: true; count: number }>("/sales/public/leads", { method: "POST", body: JSON.stringify(input) });
export const getPublicCampaign = (slug: string) => publicRequest<{ name: string; course: string | null } | null>(`/sales/public/campaigns/${encodeURIComponent(slug)}`);

/** Reklama havolasi: asosiy saytdagi forma sahifasi. */
export function campaignLink(slug: string): string {
  const host = window.location.hostname.replace(/^(?:superadmin|admin|sotuv)\./i, "");
  const port = window.location.port ? `:${window.location.port}` : "";
  return `${window.location.protocol}//${host}${port}/kurs?c=${slug}`;
}
