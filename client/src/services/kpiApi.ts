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
  ratings: { period: string; rating: KpiRating | null; amount: number; baseSalary: number; resultsAmount: number; eventsAmount: number; attendanceAmount: number; total: number; note: string }[];
}

export const getMyKpi = () => adminApi<MyKpi>("/kpi/me");
