import { siteHostname } from "./subdomains";
import { adminApi } from "./adminApi";
const API_BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

export type LeadStatus = "new" | "no_answer" | "callback" | "interested" | "visit_planned" | "enrolled" | "rejected" | "missed";
export type CallResult = "no_answer" | "callback" | "interested" | "visit_planned" | "rejected" | "note";
/** Tarixdagi yozuv: sotuvchi tanlamaydi (tizim lidni bazaga qaytarganda yoziladi). */
export type CallLogResult = CallResult | "released";
export type CampaignChannel = "instagram" | "telegram" | "facebook" | "youtube" | "other";

export interface Lead {
  id: number; source: "site" | "campaign" | "manual"; campaignId: number | null; campaignName: string | null; campaignChannel: CampaignChannel | null;
  familyId: number | null; firstName: string; lastName: string; birthDate: string | null; phone: string; extraPhone: string | null; parentName: string | null;
  partnerId: number | null; partnerName: string | null; partnerKind: PartnerKind | null; partnerPhone: string | null;
  course: string | null; note: string | null; status: LeadStatus; callbackAt: string | null; assigneeId: number | null; assigneeName: string | null;
  studentId: string | null; studentName: string | null; matchedAt: string | null; createdAt: string; updatedAt: string; calls: number;
  sameBirthLeadId: number | null; sameBirthLeadName: string | null; sameBirthTwin: boolean | null; sameBirthCount: number;
  lockedAt: string | null; releaseAt: string | null; visitFilialId: number | null; visitFilialName: string | null;
  lastCallAt: string | null; lastCallByName: string | null; callbackByName: string | null;
}
export interface LeadCall { id: number; result: CallLogResult; note: string | null; callbackAt: string | null; at: string; userName: string | null }
export interface LeadDetail {
  lead: Lead; calls: LeadCall[];
  family: { id: number; name: string; birthDate: string | null; status: LeadStatus }[];
  sameBirth: { id: number; name: string; phone: string; status: LeadStatus; createdAt: string; twin: boolean }[];
}
export interface LeadStats { new: number; pool: number; mine: number; due: number; monthLeads: number; monthEnrolled: number; myMonthEnrolled: number; myMonthKpi: number }
export interface LeadFunnel { leads: number; came: number; paid: number; leftEarly: number }
export interface LeadList { items: Lead[]; stats: LeadStats; funnel: LeadFunnel; kpiRule: { amount: number; active: boolean } | null; canLink: boolean }
export interface Campaign { id: number; name: string; slug: string; channel: CampaignChannel; course: string | null; isActive: boolean; createdAt: string; leads: number; enrolled: number; paid: number; createdByName: string | null }
export interface ChildInput { firstName: string; lastName: string; birthDate: string; course: string }
export interface LeadInput { phone: string; extraPhone?: string; parentName?: string; campaign?: string; partner?: string; note?: string; children: ChildInput[] }

export const STATUS_LABEL: Record<LeadStatus, string> = {
  new: "Yangi, hali qöng‘iroq qilinmagan", no_answer: "Javob bermadi", callback: "Qayta qöng‘iroq qilinadi", interested: "Qiziqdi",
  visit_planned: "Markazga keliş belgilandi", enrolled: "Öquvçi böldi", rejected: "Rad etdi",
  missed: "Kelişildi, lekin gaplaşilmadi",
};
export const STATUS_SHORT: Record<LeadStatus, string> = {
  new: "Yangi", no_answer: "Javob bermadi", callback: "Qayta qöng‘iroq", interested: "Qiziqdi", visit_planned: "Keliş belgilandi", enrolled: "Öquvçi böldi", rejected: "Rad etdi",
  missed: "Gaplaşilmadi",
};
export const STATUS_TONE: Record<LeadStatus, string> = {
  new: "bg-sky-100 text-sky-800", no_answer: "bg-gray-100 text-gray-700", callback: "bg-amber-100 text-amber-800", interested: "bg-violet-100 text-violet-800",
  visit_planned: "bg-indigo-100 text-indigo-800", enrolled: "bg-emerald-100 text-emerald-800", rejected: "bg-rose-100 text-rose-700",
  missed: "bg-red-100 text-red-800",
};
export const RESULT_LABEL: Record<CallLogResult, string> = {
  no_answer: "Javob bermadi", callback: "Keyinroq qöng‘iroq qiliş kerak", interested: "Qiziqdi, öylab köradi", visit_planned: "Uçrashuv belgilandi (markazga keliş vaqti kelişildi)",
  rejected: "Rad etdi (kerak emas)", note: "Faqat izoh", released: "Umumiy bazaga qaytdi",
};
/** Sotuvchi tanlaydigan natijalar. */
export const CALL_RESULTS: CallResult[] = ["no_answer", "callback", "interested", "visit_planned", "rejected"];
export const CHANNEL_LABEL: Record<CampaignChannel, string> = { instagram: "Instagram", telegram: "Telegram", facebook: "Facebook", youtube: "YouTube", other: "Boşqa" };
export const SOURCE_LABEL: Record<Lead["source"], string> = { site: "Sayt", campaign: "Reklama havolasi", manual: "Qölda kiritilgan" };

export const getLeads = (filter: { status?: string; mine?: boolean; pool?: boolean; q?: string; due?: boolean; partner?: boolean }) => {
  const params = new URLSearchParams();
  if (filter.status) params.set("status", filter.status);
  if (filter.mine) params.set("mine", "1");
  if (filter.pool) params.set("pool", "1");
  if (filter.due) params.set("due", "1");
  if (filter.q) params.set("q", filter.q);
  if (filter.partner !== undefined) params.set("partner", filter.partner ? "1" : "0");
  return adminApi<LeadList>(`/sales/leads?${params}`);
};
export const getLead = (id: number) => adminApi<LeadDetail>(`/sales/leads/${id}`);
export const addLeadCall = (id: number, input: { result: CallResult; note?: string; callbackAt?: string; filialId?: number }) =>
  adminApi<{ ok: true }>(`/sales/leads/${id}/calls`, { method: "POST", body: JSON.stringify(input) });
export const createManualLead = (input: LeadInput) => adminApi<{ ok: true; count: number }>("/sales/leads", { method: "POST", body: JSON.stringify(input) });
export const assignLead = (id: number, assigneeId: number | null) => adminApi<{ ok: true }>(`/sales/leads/${id}/assign`, { method: "PATCH", body: JSON.stringify({ assigneeId }) });
export interface ExpectedVisit {
  id: number; name: string; phone: string; course: string | null; parentName: string | null; birthDate: string | null;
  visitAt: string | null; arrivedAt: string | null; filialName: string | null; assigneeName: string | null;
}
export interface VisitPrefill { fullName: string; phone: string; extraPhone: string | null; birthDate: string | null; parentName: string | null; course: string | null }
/** Menejer qabuli: sotuv markazga kelishini kelishgan mijozlar. */
export const getExpectedVisits = () => adminApi<ExpectedVisit[]>("/sales/link/expected");
export const markVisitArrived = (id: number) => adminApi<{ ok: true; already: boolean }>(`/sales/link/${id}/arrived`, { method: "POST" });
export const getVisitPrefill = (id: number) => adminApi<VisitPrefill>(`/sales/link/${id}/prefill`);
export const getSalesStaff = () => adminApi<{ id: number; fullName: string }[]>("/sales/staff");
export type FunnelRow = { leads: number; planned: number; came: number; paid: number };
export interface SalesOverview {
  from: string; to: string;
  totals: FunnelRow & { today: number; pool: number; rejected: number };
  byFilial: (FunnelRow & { id: number | null; name: string })[];
  bySeller: { id: number; name: string; filialName: string | null; called: number; planned: number; came: number; paid: number; lockedNow: number }[];
  bySource: (FunnelRow & { source: "site" | "campaign" | "manual" | "partner" })[];
  byCampaign: (FunnelRow & { id: number; name: string; channel: CampaignChannel })[];
}
export const getSalesOverview = (from: string, to: string) => adminApi<SalesOverview>(`/sales/overview?from=${from}&to=${to}`);
export interface DueLead {
  id: number; name: string; phone: string; status: LeadStatus; callbackAt: string | null; assigneeId: number | null; assigneeName: string | null;
  lastCallAt: string | null; lastCallByName: string | null; calls: number; overdue: boolean;
}
/** Yoshulli: bugun qöng‘iroq qiliş kerak lidlar (hammasi, sotuvçi böyiça guruhlash klientda). */
export const getDueToday = () => adminApi<{ items: DueLead[] }>("/sales/due-today");
export const remindSeller = (userId: number) => adminApi<{ ok: true; count: number }>(`/sales/remind/${userId}`, { method: "POST" });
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
  const host = siteHostname(window.location.hostname);
  const port = window.location.port ? `:${window.location.port}` : "";
  return `${window.location.protocol}//${host}${port}/kurs?c=${slug}`;
}

/* ---------- Hamkorlik ---------- */
export type PartnerKind = "student" | "staff" | "outside";
export const PARTNER_KIND_LABEL: Record<PartnerKind, string> = { student: "Öquvçi", staff: "Xodim", outside: "Tizimdan taşqari" };
export interface Partner {
  id: number; kind: PartnerKind; fullName: string; phone: string | null; about: string | null; birthYear: number | null; address: string | null; profession: string | null; workplace: string | null; slug: string; status: "new" | "contacted";
  isActive: boolean; createdAt: string; leads: number; enrolled: number; earned: number; unpaid: number;
  /** Yoshulli qo'ygan alohida mukofot; null bo'lsa umumiy summa ishlaydi. */
  rewardAmount: number | null;
}
export interface PartnerReward { id: number; amount: number; createdAt: string; paidAt: string | null; method: "cash" | "card" | null; leadName: string }
export interface PartnerMe { partner: Partner; reward: number; rewards: PartnerReward[] }
export interface PartnerRewardRow extends PartnerReward {
  paidByName: string | null; partnerId: number; partnerName: string; partnerKind: PartnerKind; partnerPhone: string | null;
  /** Hamkor botda pulni so'ragan bo'lsa (faqat berilmagan mukofotlarda). */
  payoutMethod: "cash" | "card" | null; payoutCard: string | null;
}
export interface SalesSettings {
  missedGraceMin: number; missedFine: number; partnerReward: number;
  rules: { key: "sales_enrolled" | "sales_enrolled_partner"; amount: number; active: boolean }[];
}

export const getMyPartner = () => adminApi<PartnerMe>("/partners/me");
/** Hamkor ro'yxatdan o'tadigan Telegram bot havolasi (sozlanmagan bo'lsa null). */
export const getPartnerBot = () => publicRequest<{ url: string | null }>("/partners/public/bot");
export const getPartners = (kind?: PartnerKind) => adminApi<Partner[]>(`/sales/partners${kind ? `?kind=${kind}` : ""}`);
export const patchPartner = (id: number, input: { status?: "new" | "contacted"; isActive?: boolean; rewardAmount?: number | null }) =>
  adminApi<{ ok: true }>(`/sales/partners/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const getPartnerRewards = (unpaid: boolean) => adminApi<PartnerRewardRow[]>(`/sales/partner-rewards${unpaid ? "?unpaid=1" : ""}`);
export const payPartnerReward = (id: number, method: "cash" | "card") =>
  adminApi<{ ok: true }>(`/sales/partner-rewards/${id}/pay`, { method: "POST", body: JSON.stringify({ method }) });
export const getSalesSettings = () => adminApi<SalesSettings>("/sales/settings");
export const saveSalesSettings = (input: Partial<SalesSettings>) => adminApi<SalesSettings>("/sales/settings", { method: "PUT", body: JSON.stringify(input) });

/** Hamkorning shaxsiy havolasi: asosiy saytdagi kursga yozilish formasi. */
export function partnerLink(slug: string): string {
  return campaignLink(slug).replace("/kurs?c=", "/kurs?h=");
}

// ---- Kutilayotgan guruhlar (sotuv ham ko'radi) ----
export interface WaitingGroup {
  id: number; name: string; subject: string; level: number; capacity: number; memberCount: number;
  schedule: Array<{ day_of_week: number; start_time: string; end_time: string }>;
  createdAt: string; filialName: string | null; teacherName: string | null; managerName: string | null;
}
export const getWaitingGroups = () => adminApi<WaitingGroup[]>("/groups/waiting");
