import { adminApi, buildQuery, type Paged, type QueryValue } from "./adminApi";
import { getAdminToken } from "./auth";

// ---- Test savollari (Akademik) ----

export interface ExamQuestion {
  id: number;
  subject: string;
  level: number;
  topic: string;
  prompt: string;
  answer: string;
  /** Saqlangan 4 ta javob varianti (bo'lmasa null — variantlar avtomatik). */
  options: string[] | null;
  correctIndex: number | null;
  isActive: boolean;
  createdAt: string;
}

export interface ExamSubject {
  subject: string;
  /** Har daraja bo'yicha faol savollar soni (4 ta element). */
  levels: number[];
  ready: boolean;
}

export type ExamQuestionInput = {
  subject: string;
  level: number;
  prompt: string;
  answer?: string;
  options?: string[];
  correctIndex?: number;
  topic?: string;
};

export const getExamSubjects = () => adminApi<ExamSubject[]>("/exam/subjects");
export const getExamQuestions = (subject?: string) =>
  adminApi<ExamQuestion[]>(`/exam/questions${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`);
export const getExamQuestionsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<ExamQuestion>>(`/exam/questions${buildQuery(params)}`);
export const createExamQuestion = (input: ExamQuestionInput) =>
  adminApi<ExamQuestion>("/exam/questions", { method: "POST", body: JSON.stringify(input) });
export const updateExamQuestion = (id: number, input: Partial<ExamQuestionInput> & { isActive?: boolean }) =>
  adminApi<ExamQuestion>(`/exam/questions/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteExamQuestion = (id: number) =>
  adminApi<{ deleted: boolean }>(`/exam/questions/${id}`, { method: "DELETE" });

export interface ExamImportResult {
  created: number;
  failed: number;
  errors: string[];
}

/** Savollarni fayldan import (.json yoki .csv/.txt). */
export async function importExamQuestions(file: File): Promise<ExamImportResult> {
  const token = getAdminToken();
  if (!token) throw new Error("Admin avtorizatsiyasi talab qilinadi.");
  const form = new FormData();
  form.append("file", file);
  const response = await fetch(`${(import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "")}/exam/questions/import`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error((Array.isArray(data.message) ? data.message.join(" ") : data.message) || "Import xatosi.");
  }
  return data as ExamImportResult;
}

// ---- Sinflar (xonalar) ----

export interface Room {
  id: number;
  name: string;
  capacity: number;
  note: string;
  isActive: boolean;
  groupCount: number;
}

export const getRooms = () => adminApi<Room[]>("/rooms");
export const createRoom = (input: { name: string; capacity: number; note?: string }) =>
  adminApi<Room>("/rooms", { method: "POST", body: JSON.stringify(input) });
export const updateRoom = (id: number, input: Partial<{ name: string; capacity: number; note: string; isActive: boolean }>) =>
  adminApi<Room>(`/rooms/${id}`, { method: "PATCH", body: JSON.stringify(input) });

// ---- Moliya ----

export type PaymentMethod = "cash" | "card" | "transfer";

export interface Payment {
  id: number;
  studentId: string;
  studentName: string;
  groupId: number | null;
  groupName: string | null;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  note: string;
  receiptUrl: string | null;
  createdByName: string | null;
}

export interface Expense {
  id: number;
  category: string;
  amount: number;
  spentAt: string;
  note: string;
  receiptUrl: string | null;
  createdByName: string | null;
}

export interface FinanceMonth {
  month: string;
  income: number;
  expenses: number;
  bookSpend: number;
  balance: number;
}

export interface FinanceSummary {
  months: FinanceMonth[];
  totals: { income: number; expenses: number; bookSpend: number; balance: number };
}

export interface DebtItem {
  studentId: string;
  fullName: string;
  phone: string;
  parentPhone: string;
  groups: string;
  monthlyTotal: number;
  expected: number;
  paid: number;
  debt: number;
  monthsBehind: number;
  lastPaymentAt: string | null;
  lastReminderAt: string | null;
}

export interface ReminderReport {
  provider: string;
  delivers: boolean;
  summary: { sent: number; logged: number; failed: number; skipped: number };
  results: { studentId: string; fullName: string; status: "sent" | "logged" | "failed" | "skipped"; reason: string }[];
}

export interface DebtReport {
  items: DebtItem[];
  totals: { students: number; debt: number };
}

const range = (from: string, to: string) => `?from=${from}&to=${to}`;

export const getPayments = (from: string, to: string) => adminApi<Payment[]>(`/finance/payments${range(from, to)}`);
export const getPaymentsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Payment> & { totalAmount: number }>(`/finance/payments${buildQuery(params)}`);
export const createPayment = (input: {
  studentId: string;
  groupId?: number;
  amount: number;
  method: PaymentMethod;
  paidAt?: string;
  note?: string;
  receiptUrl?: string;
}) => adminApi<Payment>("/finance/payments", { method: "POST", body: JSON.stringify(input) });
export const deletePayment = (id: number) => adminApi<{ message: string }>(`/finance/payments/${id}`, { method: "DELETE" });

export const getExpenses = (from: string, to: string) => adminApi<Expense[]>(`/finance/expenses${range(from, to)}`);
export const getExpensesPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Expense> & { totalAmount: number }>(`/finance/expenses${buildQuery(params)}`);
export const createExpense = (input: { category: string; amount: number; spentAt?: string; note?: string; receiptUrl?: string }) =>
  adminApi<Expense>("/finance/expenses", { method: "POST", body: JSON.stringify(input) });
export const deleteExpense = (id: number) => adminApi<{ message: string }>(`/finance/expenses/${id}`, { method: "DELETE" });

export const getDebts = (groupId?: number) => adminApi<DebtReport>(`/finance/debts${groupId ? `?groupId=${groupId}` : ""}`);
export const getDebtsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<DebtItem> & { totals: DebtReport["totals"] }>(`/finance/debts${buildQuery(params)}`);
export const sendDebtReminders = (studentIds?: string[]) =>
  adminApi<ReminderReport>("/notifications/debt-reminders", { method: "POST", body: JSON.stringify(studentIds ? { studentIds } : {}) });
export const getFinanceSummary = (months = 12) => adminApi<FinanceSummary>(`/finance/summary?months=${months}`);

// ---- Hisobotlar ----

export interface ReportOverview {
  range: { from: string; to: string };
  students: {
    registered: number;
    byStatus: { status: string; count: number }[];
    bySource: { source: string; count: number }[];
  };
  exams: { subject: string; level: number; count: number; avgPercent: number | null }[];
  groups: { groups: number; seats: number; filled: number };
  books: { status: string; count: number; total: number; paid: number }[];
  applications: { status: string; count: number }[];
  finance: { income: number; expenses: number; bookSpend: number; balance: number };
}

export const getReportOverview = (from: string, to: string) =>
  adminApi<ReportOverview>(`/reports/overview${range(from, to)}`);

// ---- Sozlamalar ----

export interface AppSettings {
  centerName: string;
  phone: string;
  address: string;
  defaultGroupCapacity: number;
}

export const getSettings = () => adminApi<AppSettings>("/settings");
export const saveSettings = (input: Partial<AppSettings>) =>
  adminApi<AppSettings>("/settings", { method: "PUT", body: JSON.stringify(input) });
export const changePassword = (currentPassword: string, newPassword: string) =>
  adminApi<{ message: string }>("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ currentPassword, newPassword }),
  });
