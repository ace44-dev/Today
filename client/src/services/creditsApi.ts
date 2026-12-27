import { adminApi } from "./adminApi";

export type CreditStatus = "pending" | "reviewed" | "approved" | "active" | "paid" | "rejected" | "cancelled";

/** Avans mezoni: `ok: null` — bu lavozimga tegishli emas. */
export interface CreditCriterion { key: "tenure" | "fines" | "kpi"; label: string; ok: boolean | null; detail: string }

export interface CreditProfile {
  userId: number; fullName: string; role: string;
  eligible: boolean; reasons: string[];
  criteria: CreditCriterion[];
  basis: number; tenureMonths: number; limit: number; maxMonths: number; maxInstallmentShare: number;
}

export interface CreditEvent { action: string; note: string | null; at: string; actorName: string | null }
export interface CreditLoan {
  id: number; userId: number; fullName: string; role: string; filialName: string | null;
  amount: number; requestedAmount: number; months: number; firstMonth: string | null; reason: string; status: CreditStatus;
  basis: number; limitAmount: number; snapshot: { criteria?: CreditCriterion[]; tenureMonths?: number } | null;
  reviewedAt: string | null; reviewedByName: string | null; reviewNote: string | null;
  decidedAt: string | null; decidedByName: string | null; decisionNote: string | null;
  disbursedAt: string | null; disbursedByName: string | null; disbursedMethod: "cash" | "card" | null; closedAt: string | null; createdAt: string;
  repaid: number; repayments: { month: string; amount: number }[]; events: CreditEvent[];
}

export interface CreditSettings {
  disabledRoles: string[]; minTenureMonths: number; maxFineShare: number; minKpi: number; maxMonths: number; maxMultiplier: number;
}

export const getMyCredit = () => adminApi<{ profile: CreditProfile; loans: CreditLoan[] }>("/credits/me");
export const requestCredit = (body: { amount: number; months: number; reason?: string }) =>
  adminApi<CreditLoan>("/credits/requests", { method: "POST", body: JSON.stringify(body) });
export const cancelCredit = (id: number, reason?: string) =>
  adminApi<CreditLoan>(`/credits/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });

export const getCredits = (status?: string) => adminApi<CreditLoan[]>(`/credits${status ? `?status=${encodeURIComponent(status)}` : ""}`);
export const getCreditProfiles = () => adminApi<CreditProfile[]>("/credits/profiles");
export const reviewCredit = (id: number, body: { decision: "approved" | "rejected"; note?: string }) =>
  adminApi<CreditLoan>(`/credits/${id}/review`, { method: "POST", body: JSON.stringify(body) });
export const decideCredit = (id: number, body: { decision: "approved" | "rejected"; note?: string; amount?: number; months?: number }) =>
  adminApi<CreditLoan>(`/credits/${id}/decide`, { method: "POST", body: JSON.stringify(body) });
export const disburseCredit = (id: number, method: "cash" | "card") =>
  adminApi<CreditLoan>(`/credits/${id}/disburse`, { method: "POST", body: JSON.stringify({ method }) });
export const getCreditSettings = () => adminApi<CreditSettings>("/credits/settings");
export const saveCreditSettings = (body: Partial<CreditSettings>) =>
  adminApi<CreditSettings>("/credits/settings", { method: "PUT", body: JSON.stringify(body) });

export const STATUS_LABEL: Record<CreditStatus, string> = {
  pending: "Bosh moliyaçida", reviewed: "Yoshullida", approved: "Tasdiqlangan, pul berilmagan", active: "Uşlanmoqda", paid: "Qaytarilgan", rejected: "Rad etilgan", cancelled: "Bekor qilingan",
};
export const STATUS_CLASS: Record<CreditStatus, string> = {
  pending: "bg-amber-50 text-amber-700", reviewed: "bg-amber-50 text-amber-700", approved: "bg-sky-50 text-sky-700", active: "bg-green-50 text-green-700",
  paid: "bg-gray-100 text-gray-600", rejected: "bg-red-50 text-red-700", cancelled: "bg-gray-100 text-gray-500",
};
export const EVENT_LABEL: Record<string, string> = {
  requested: "So‘rov yuborildi", reviewed: "Bosh moliyaçi ma’qulladi", approved: "Yoshulli tasdiqladi", rejected: "Rad etildi", disbursed: "Pul berildi", cancelled: "Bekor qilindi",
};
