import { adminApi } from "./adminApi";
import type { TestQuestion } from "../qabul/questions";

// ---- Test savollari (Akademik) ----

export interface ExamQuestion {
  id: number;
  subject: string;
  level: number;
  prompt: string;
  answer: string;
  isActive: boolean;
  createdAt: string;
}

export interface ExamSubject {
  subject: string;
  /** Har daraja bo'yicha faol savollar soni. */
  levels: number[];
  ready: boolean;
}

export type ExamQuestionInput = { subject: string; level: number; prompt: string; answer: string };

export const getExamSubjects = () => adminApi<ExamSubject[]>("/exam/subjects");
export const getExamQuestions = (subject?: string) =>
  adminApi<ExamQuestion[]>(`/exam/questions${subject ? `?subject=${encodeURIComponent(subject)}` : ""}`);
export const createExamQuestion = (input: ExamQuestionInput) =>
  adminApi<ExamQuestion>("/exam/questions", { method: "POST", body: JSON.stringify(input) });
export const updateExamQuestion = (id: number, input: Partial<ExamQuestionInput> & { isActive?: boolean }) =>
  adminApi<ExamQuestion>(`/exam/questions/${id}`, { method: "PATCH", body: JSON.stringify(input) });

/** Examiner uchun tayyor test: har darajadan 10 tadan, jami 30 savol. */
export async function getExamTest(subject: string): Promise<TestQuestion[]> {
  const test = await adminApi<{ questions: TestQuestion[] }>(`/exam/tests/${encodeURIComponent(subject)}`);
  return test.questions;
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
  createdByName: string | null;
}

export interface Expense {
  id: number;
  category: string;
  amount: number;
  spentAt: string;
  note: string;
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

const range = (from: string, to: string) => `?from=${from}&to=${to}`;

export const getPayments = (from: string, to: string) => adminApi<Payment[]>(`/finance/payments${range(from, to)}`);
export const createPayment = (input: {
  studentId: string;
  groupId?: number;
  amount: number;
  method: PaymentMethod;
  paidAt?: string;
  note?: string;
}) => adminApi<Payment>("/finance/payments", { method: "POST", body: JSON.stringify(input) });
export const deletePayment = (id: number) => adminApi<{ message: string }>(`/finance/payments/${id}`, { method: "DELETE" });

export const getExpenses = (from: string, to: string) => adminApi<Expense[]>(`/finance/expenses${range(from, to)}`);
export const createExpense = (input: { category: string; amount: number; spentAt?: string; note?: string }) =>
  adminApi<Expense>("/finance/expenses", { method: "POST", body: JSON.stringify(input) });
export const deleteExpense = (id: number) => adminApi<{ message: string }>(`/finance/expenses/${id}`, { method: "DELETE" });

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
