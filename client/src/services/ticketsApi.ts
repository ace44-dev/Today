import { adminApi } from "./adminApi";

export type Department = "superadmin" | "hr" | "finance" | "manager" | "academic" | "legal";
export type TicketStatus = "new" | "in_progress" | "resolved" | "rejected";

export interface TicketPost { id: number; authorId: number | null; authorName: string | null; authorRole: string | null; text: string; system: boolean; at: string }
export interface Ticket {
  id: number; department: Department; /** Anonim: muallifni faqat superadmin va muallifning o'zi ko'radi. */ isAnonymous: boolean; subject: string; status: TicketStatus; filialId: number | null; filialName: string | null;
  authorId: number; authorName: string; authorRole: string | null;
  assigneeId: number | null; assigneeName: string | null; assigneeRole: string | null; assignedByName: string | null; assignedAt: string | null;
  resolution: string | null; resolvedByName: string | null; resolvedAt: string | null;
  authorSeenAt: string | null; staffSeenAt: string | null; createdAt: string; updatedAt: string; posts: TicketPost[];
}
export interface StaffUser { id: number; fullName: string; role: string; filialName: string | null }

export const getTickets = () => adminApi<{ mine: Ticket[]; inbox: Ticket[]; canRoute: boolean; departments: Record<Department, string>; anonymousDepartments: Department[]; sendDepartments?: Department[] }>("/tickets");
export const getTicketStaff = () => adminApi<StaffUser[]>("/tickets/staff");
export const createTicket = (body: { department: Department; subject: string; text: string; anonymous?: boolean }) =>
  adminApi<Ticket>("/tickets", { method: "POST", body: JSON.stringify(body) });
export const postTicket = (id: number, text: string) => adminApi<Ticket>(`/tickets/${id}/posts`, { method: "POST", body: JSON.stringify({ text }) });
export const assignTicket = (id: number, assigneeId: number, note?: string) =>
  adminApi<Ticket>(`/tickets/${id}/assign`, { method: "POST", body: JSON.stringify({ assigneeId, note }) });
export const setTicketStatus = (id: number, status: TicketStatus, resolution?: string) =>
  adminApi<Ticket>(`/tickets/${id}/status`, { method: "POST", body: JSON.stringify({ status, resolution }) });
export const seenTicket = (id: number) => adminApi<{ ok: true }>(`/tickets/${id}/seen`, { method: "POST" });

export const DEPARTMENT_HINT: Record<Department, string> = {
  finance: "Oylik, avans, KPI yoki jarima hisobi, tölov xatolari",
  hr: "Ta’til, ruxsat, davomat, smena, işga oid hujjatlar",
  manager: "Filialdagi sinf, jadval, guruh, öquvçilar bilan bog‘liq masalalar",
  academic: "Dars rejasi, öquv materiallari, natijalar, imtihon",
  legal: "Şartnoma, qarzdorlik, huquqiy masalalar",
  superadmin: "Yuqoridagilarga to‘g‘ri kelmaydigan yoki hal bo‘lmagan masala",
};

export const STATUS_LABEL: Record<TicketStatus, string> = { new: "Yangi", in_progress: "Körib çiqilmoqda", resolved: "Hal qilindi", rejected: "Rad etildi" };
export const STATUS_CLASS: Record<TicketStatus, string> = {
  new: "bg-amber-50 text-amber-700", in_progress: "bg-blue-50 text-blue-700", resolved: "bg-green-50 text-green-700", rejected: "bg-gray-100 text-gray-600",
};

// ---- KPI tekshiruvi (ma'lumot noto'g'ri bo'lsa qaytarish) ----
export interface ReviewEntry { id: number; userId: number; userName: string; role: string; ruleKey: string; ruleLabel: string; detail: string | null; amount: number; period: string; at: string }
export interface Reversal { id: number; userId: number | null; userName: string | null; ruleLabel: string; detail: string | null; amount: number; period: string; reason: string; reversedByName: string | null; at: string }
export const getKpiReview = () => adminApi<{ entries: ReviewEntry[]; reversals: Reversal[] }>("/kpi-review");
export const revokeKpi = (id: number, reason: string) =>
  adminApi<{ ok: true; amount: number }>(`/kpi-review/${id}/revoke`, { method: "POST", body: JSON.stringify({ reason }) });
