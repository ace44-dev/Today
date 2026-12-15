import { adminApi } from "./adminApi";

export type KpiRating = "good" | "average" | "bad";

export interface KpiSetting {
  role: string;
  goodAmount: number;
  averageAmount: number;
  badAmount: number;
  duties: string;
}

export interface KpiEmployee {
  id: number;
  fullName: string;
  role: string;
  /** Asosiy oylik (so'm). Baholangan oyda — o'sha oyga saqlangan oylik. */
  baseSalary: number;
  rating: KpiRating | null;
  /** KPI summasi (so'm); baholanmagan bo'lsa null. */
  amount: number | null;
  note: string;
  ratedAt: string | null;
  /** Faqat o'qituvchi: natijalar va tadbirlar uchun avtomatik KPI (so'm). */
  resultsAmount: number;
  eventsAmount: number;
  /** Davomat olgani uchun KPI (o'qituvchi yoki menejer). */
  attendanceAmount: number;
  /** Yangi ish turlari: to'liq anketa, nashr qilingan varaq va boshqalar. */
  ledgerAmount: number;
}

export interface KpiOverview {
  period: string;
  settings: KpiSetting[];
  employees: KpiEmployee[];
}

export const getKpi = (period: string) => adminApi<KpiOverview>(`/kpi?period=${encodeURIComponent(period)}`);

export const saveKpiSettings = (role: string, body: Omit<KpiSetting, "role">) =>
  adminApi<{ ok: true }>(`/kpi/settings/${role}`, { method: "PUT", body: JSON.stringify(body) });

export const setKpiSalary = (body: { userId: number; period: string; baseSalary: number }) =>
  adminApi<{ ok: true }>("/kpi/salary", { method: "PUT", body: JSON.stringify(body) });

export const setKpiRating = (body: { userId: number; period: string; rating: KpiRating; amount: number; note: string }) =>
  adminApi<{ ok: true }>("/kpi/ratings", { method: "PUT", body: JSON.stringify(body) });

export const clearKpiRating = (userId: number, period: string) =>
  adminApi<{ ok: true }>(`/kpi/ratings/${userId}?period=${encodeURIComponent(period)}`, { method: "DELETE" });

export interface MyKpi {
  setting: Omit<KpiSetting, "role"> | null;
  baseSalary: number;
  ratings: { period: string; rating: KpiRating | null; amount: number; baseSalary: number; resultsAmount: number; eventsAmount: number; attendanceAmount: number; ledgerAmount: number; total: number; note: string }[];
}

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
  /** auto — tizim o'zi yozadi; manual — superadmin qo'lda beradi. */
  kind: "auto" | "manual";
  /** Natija qoidalari uchun daraja jadvali; bo'sh bo'lsa bitta umumiy summa. */
  levels: KpiLevel[];
}

export const getKpiRules = () => adminApi<KpiRule[]>("/kpi/rules");

export const updateKpiRule = (key: string, body: { amount: number; active: boolean; levels?: KpiLevel[]; label?: string }) =>
  adminApi<{ ok: true }>(`/kpi/rules/${encodeURIComponent(key)}`, { method: "PUT", body: JSON.stringify(body) });

export const createKpiRule = (body: { role: string; label: string; hint?: string; amount: number }) =>
  adminApi<{ ok: true; key: string }>("/kpi/rules", { method: "POST", body: JSON.stringify(body) });

export const awardKpi = (body: { userId: number; ruleKey: string; note?: string }) =>
  adminApi<{ ok: true }>("/kpi/awards", { method: "POST", body: JSON.stringify(body) });

export const removeKpiAward = (entryId: number) => adminApi<{ ok: true }>(`/kpi/awards/${entryId}`, { method: "DELETE" });

/** Xodim o'z rolidagi faol qoidalarni ko'radi (qaysi ish uchun qancha KPI). */
export const getMyKpiRules = () => adminApi<{ key: string; label: string; hint: string; amount: number; levels: KpiLevel[] }[]>("/kpi/rules/mine");

export interface KpiHistoryItem {
  userId: number;
  userName: string;
  at: string | null;
  source: string;
  detail: string;
  amount: number;
  /** Qo'lda berilgan KPI'ning yozuv raqami (bekor qilish uchun); boshqalarda null. */
  entryId: number | null;
  manual: boolean;
}

export const getKpiHistory = (period: string, userId?: number) =>
  adminApi<KpiHistoryItem[]>(`/kpi/history?period=${encodeURIComponent(period)}${userId ? `&userId=${userId}` : ""}`);
