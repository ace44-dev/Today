import { adminApi, buildQuery } from "./adminApi";

// ---- O'rniga ishlash ----
export interface Cover {
  id: number; role: "manager" | "accountant"; filialName: string | null; absentUserId: number; absentName: string;
  coverUserId: number; coverName: string; dateFrom: string; dateTo: string; reason: string | null; createdByName: string | null; active: boolean;
}
export interface Colleague { id: number; fullName: string; role: string; filialId: number; filialName: string | null }
export const listCovers = () => adminApi<{ items: Cover[]; colleagues: Colleague[] }>("/finance/covers");
export const createCover = (body: { absentUserId: number; coverUserId?: number; dateFrom: string; dateTo: string; reason?: string }) =>
  adminApi<{ id: number }>("/finance/covers", { method: "POST", body: JSON.stringify(body) });
export const cancelCover = (id: number) => adminApi<{ id: number }>(`/finance/covers/${id}/cancel`, { method: "POST" });

// ---- Kassa ----
export interface CashRow {
  userId: number; fullName: string; role: string; filialName: string | null;
  cashIn: number; received: number; handedOut: number; inTransit: number; paidOut: number; expenses: number; balance: number;
}
export type HandoverStatus = "pending" | "confirmed" | "rejected";
export interface Handover {
  id: number; amount: number; note: string | null; status: HandoverStatus; createdAt: string; decidedAt: string | null; decisionNote: string | null;
  fromUserId: number; fromName: string; fromRole: string; toUserId: number; toName: string; filialName: string | null; decidedByName: string | null;
}
export interface MyCash {
  cash: CashRow; startDate: string | null; handovers: Handover[];
  recipients: Array<{ id: number; fullName: string; role: string }>; coveringNow: number;
}
export interface CashOverview {
  startDate: string | null; people: CashRow[]; handovers: Handover[];
  totals: { balance: number; inTransit: number; cashIn: number; paidOut: number };
  /** Tanlangan kunlardagi harakat. */
  period?: { from: string; to: string; cashIn: number; expenses: number; salaries: number; handedOver: number };
}
export const getMyCash = () => adminApi<MyCash>("/finance/cash/me");

/** Yuqori panel uchun xodimning joriy oy ko'rsatkichlari (faqat o'zining). */
export type MyMonth =
  | { applicable: false }
  | {
      applicable: true; month: string; salary: number; lessonPay: number;
      kpi: number; kpiEarned: number; kpiPenalty: number; fines: number; loan: number;
      total: number; paid: number; remaining: number;
      base?: number; bonus?: number; advance?: number;
      /** 5 ta raqam: Oylik + KPI − Jarima − Avans − boshqa = Amaldagi pul. */
      parts?: { pay: number; kpi: number; fines: number; advance: number; other: number; earned?: number; current: number };
      days?: { passed: number; total: number };
      fullName?: string; avatarUrl?: string | null; role?: string;
      fineItems?: { label: string; amount: number }[];
      /** Shu rolda qaysi ish uchun qancha KPI bor (eng kattasi oldin). */
      kpiChances?: { label: string; amount: number }[];
    };
export const getMyMonth = () => adminApi<MyMonth>("/finance/my-month");
export const createHandover = (body: { toUserId: number; amount: number; note?: string }) =>
  adminApi<{ id: number }>("/finance/cash/handovers", { method: "POST", body: JSON.stringify(body) });
export const decideHandover = (id: number, decision: "confirmed" | "rejected", note?: string) =>
  adminApi<{ id: number }>(`/finance/cash/handovers/${id}/decide`, { method: "POST", body: JSON.stringify({ decision, note }) });
export const getCashOverview = (from?: string, to?: string) =>
  adminApi<CashOverview>(`/finance/cash/overview${from && to ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : ""}`);

// ---- Oylik berish ----
export interface PayoutRight { id: number; fullName: string; filialId: number; filialName: string | null; canPay: boolean }
export const getPayoutRights = () => adminApi<PayoutRight[]>("/finance/payout-rights");
export const setPayoutRight = (userId: number, enabled: boolean) =>
  adminApi<{ id: number }>("/finance/payout-rights", { method: "PATCH", body: JSON.stringify({ userId, enabled }) });

export interface Payslip {
  userId: number; fullName: string; role: string; filialName: string | null;
  base: number; fines: number; payrollStatus: string | null; salary: number; lessonPay: number | null; kpi: number; kpiHint: string | null; total: number;
  /** Shu oy kredit (avans) bo'yicha ushlanadigan summa. */
  loan: number;
  advance: number; paidSalary: number; paidLessons: number; paid: number; remaining: number;
  /** 2+6 (davlat loyihasi) ulushi, oylikdan alohida: hozir beriladigani va davlat yoki o'quvchi puli tushgach beriladigani. */
  project: { now: number; later: number } | null;
}
export interface Payout {
  id: number; userId: number; fullName: string; role: string; month: string; kind: "advance" | "salary"; amount: number; method: "cash" | "card";
  note: string | null; paidByName: string; createdAt: string; cancelledAt: string | null; cancelledByName: string | null; cancelReason: string | null; filialName: string | null;
}
export interface PayslipList { month: string; items: Payslip[]; totals: { total: number; paid: number; remaining: number }; canPay: boolean; payouts: Payout[] }
export const getPayslips = (month?: string) => adminApi<PayslipList>(`/finance/payslips${buildQuery({ month })}`);
export const createPayout = (body: { userId: number; month: string; kind: "advance" | "salary"; amount: number; method: "cash" | "card"; note?: string }) =>
  adminApi<{ id: number; remaining: number }>("/finance/payouts", { method: "POST", body: JSON.stringify(body) });
export const cancelPayout = (id: number, reason: string) =>
  adminApi<{ id: number }>(`/finance/payouts/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });
