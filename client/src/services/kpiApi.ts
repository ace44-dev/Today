import { adminApi } from "./adminApi";

export interface KpiEmployee {
  id: number;
  fullName: string;
  role: string;
  /** Oylik (so'm): "Oyliklar" bo'limida belgilanadi. */
  monthlySalary: number;
  resultsAmount: number;
  eventsAmount: number;
  /** Davomat olgani uchun KPI (o'qituvchi yoki menejer). */
  attendanceAmount: number;
  /** Tayyor ishlar: to'liq anketa, nashr qilingan varaq va boshqalar. */
  ledgerAmount: number;
  /** Bajarilgan vazifalar uchun KPI. */
  tasksAmount: number;
  /** Olib qo'yilgan KPI (manfiy yoki 0). */
  penaltyAmount: number;
  /** Shu oydagi barcha KPI yig'indisi. */
  kpiAmount: number;
  /** Menejer: saqlab qolish 90% dan kam bo'lgani uchun oy KPI'si bekor qilingan. */
  cancelled?: boolean;
  cancelReason?: string;
  cancelledAmount?: number;
}

export interface KpiOverview {
  period: string;
  employees: KpiEmployee[];
}

export const getKpi = (period: string) => adminApi<KpiOverview>(`/kpi?period=${encodeURIComponent(period)}`);

export interface MyKpi {
  monthlySalary: number;
  months: {
    period: string;
    resultsAmount: number;
    eventsAmount: number;
    attendanceAmount: number;
    ledgerAmount: number;
    tasksAmount: number;
    penaltyAmount: number;
    kpiAmount: number;
    total: number;
    cancelled?: boolean;
    cancelReason?: string;
  }[];
}

/** KPI oladigan rollar (serverdagi `KPI_ROLES` bilan bir xil); boshqa rollarda `/kpi/me` 403 qaytaradi. */
export const KPI_ROLES: readonly string[] = ["manager", "examiner", "teacher", "author", "warehouse", "branch", "yurist", "accountant", "support_teacher"];

export const getMyKpi = () => adminApi<MyKpi>("/kpi/me");

export interface KpiLevel {
  label: string;
  amount: number;
}

export interface KpiRule {
  key: string;
  role: string;
  label: string;
  hint: string;
  amount: number;
  active: boolean;
  sort: number;
  /** Natija qoidalari uchun daraja jadvali; bo'sh bo'lsa bitta umumiy summa. */
  levels: KpiLevel[];
  /** `plan` — belgilangan summa plan foiziga qarab beriladi (moliyachi). */
  kind: string;
  currency: "UZS" | "USD";
  /** 1 dollar necha so'm (faqat currency = USD). */
  usdRate: number;
  /** Oy tugagach qolgan to'lov hisoblanadigan kunlar soni. */
  graceDays: number;
  /** Faqat plan qoidasi: reja kamida shu foiz yig'ilganda KPI beriladi (0 = chegara yo'q). */
  minPercent: number;
  /** Faqat «kelishildi» qoidasi: summa chegirma foizi qadar kamayadi. */
  discountScaled: boolean;
}

export const getKpiRules = () => adminApi<KpiRule[]>("/kpi/rules");

export const updateKpiRule = (key: string, body: { amount: number; active: boolean; levels?: KpiLevel[]; currency?: "UZS" | "USD"; usdRate?: number; graceDays?: number; minPercent?: number; discountScaled?: boolean }) =>
  adminApi<{ ok: true }>(`/kpi/rules/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify(body) });

/** KPI olib qo'yish: sabab majburiy; summa musbat son, tizim uni manfiy yozadi. */
export const penalizeKpi = (body: { userId: number; amount: number; reason: string }) =>
  adminApi<{ ok: true }>("/kpi/penalties", { method: "POST", body: JSON.stringify(body) });

export const removeKpiPenalty = (entryId: number) => adminApi<{ ok: true }>(`/kpi/penalties/${entryId}`, { method: "DELETE" });

/** Xodim o'z rolidagi faol qoidalarni ko'radi (qaysi ish uchun qancha KPI). */
export const getMyKpiRules = () => adminApi<{ key: string; label: string; hint: string; amount: number; levels: KpiLevel[]; kind?: string; currency?: "UZS" | "USD"; usdRate?: number; graceDays?: number }[]>("/kpi/rules/mine");

export const getMyKpiHistory = (period: string) => adminApi<KpiHistoryItem[]>(`/kpi/me/history?period=${encodeURIComponent(period)}`);

export interface KpiHistoryItem {
  userId: number;
  userName: string;
  at: string | null;
  source: string;
  detail: string;
  amount: number;
  /** Olib qo'yilgan KPI yozuvining raqami (qaytarish uchun); boshqalarda null. */
  entryId: number | null;
  penalty: boolean;
}

export const getKpiHistory = (period: string, userId?: number) =>
  adminApi<KpiHistoryItem[]>(`/kpi/history?period=${encodeURIComponent(period)}${userId ? `&userId=${userId}` : ""}`);

export type RetentionStatus = "retained" | "unpaid" | "left";

export interface RetentionStudent {
  studentId: string;
  fullName: string;
  groups: string;
  status: RetentionStatus;
  required: number;
  paid: number;
}

export interface RetentionResult {
  managerId: number;
  managerName: string;
  period: string;
  total: number;
  left: number;
  unpaid: number;
  retained: number;
  percent: number | null;
  passed: boolean;
  closed: boolean;
  provisional: boolean;
  cancelled: boolean;
  threshold: number;
  awardAmount: number | null;
}

export interface RetentionView {
  period: string;
  today: string;
  threshold: number;
  firstPeriod: string;
  config?: RetentionConfig;
  managers: RetentionResult[];
  students: RetentionStudent[];
}

export interface RetentionConfig { threshold: number; ratePct: number; settleDay: number }
export const saveRetentionConfig = (body: Partial<RetentionConfig>) => adminApi<RetentionConfig>("/retention/config", { method: "PUT", body: JSON.stringify(body) });

export const getRetention = (period: string, managerId?: number) =>
  adminApi<RetentionView>(`/retention?period=${encodeURIComponent(period)}${managerId ? `&managerId=${managerId}` : ""}`);

/** Superadmin: saqlab qolish natijasi o'tgan menejerga KPI belgilaydi (0 — olib tashlaydi). */
export const awardRetention = (body: { userId: number; period: string; amount: number }) =>
  adminApi<{ ok: true }>("/retention/award", { method: "POST", body: JSON.stringify(body) });
