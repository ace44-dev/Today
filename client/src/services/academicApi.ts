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
  /** Testga har bosqichdan nechta savol tushishi. */
  sizes: number[];
  ready: boolean;
}

export const setExamSizes = (subject: string, sizes: number[]) =>
  adminApi<{ subject: string; sizes: number[] }>(`/exam/subjects/${encodeURIComponent(subject)}/sizes`, {
    method: "PUT",
    body: JSON.stringify({ sizes }),
  });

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

export type PaperSubjectKind = "school" | "humanities" | "language" | "any";
export type PaperSubject = { id: number; name: string; slug: string; kind: PaperSubjectKind; sort: number; isActive: boolean };
/** Imtihon fanlari ro'yxati (savol tuzuvchi menyusi); nofaollar ham keladi. */
export const getPaperSubjects = () => adminApi<PaperSubject[]>("/exam-subjects");
export const createPaperSubject = (input: { name: string }) =>
  adminApi<PaperSubject>("/exam-subjects", { method: "POST", body: JSON.stringify(input) });
export const updatePaperSubject = (id: number, input: { kind?: PaperSubjectKind; isActive?: boolean }) =>
  adminApi<PaperSubject>(`/exam-subjects/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deletePaperSubject = (id: number) => adminApi<{ ok: true }>(`/exam-subjects/${id}`, { method: "DELETE" });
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

/** Savollarni fayldan import (matn, .json yoki .csv). `defaults` fayl o'zida bermagan fan va bosqich uchun. */
export async function importExamQuestions(file: File, defaults: { subject?: string; level?: number } = {}): Promise<ExamImportResult> {
  const token = getAdminToken();
  if (!token) throw new Error("Admin avtorizatsiyasi talab qilinadi.");
  const form = new FormData();
  form.append("file", file);
  const query = new URLSearchParams();
  if (defaults.subject) query.set("subject", defaults.subject);
  if (defaults.level) query.set("level", String(defaults.level));
  const suffix = query.size ? `?${query}` : "";
  const response = await fetch(`${(import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "")}/exam/questions/import${suffix}`, {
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
  /** Support kabinasi: 5 o'quvchigacha, support darslari uchun. */
  isCabin?: boolean;
  groupCount: number;
}

export const getRooms = () => adminApi<Room[]>("/rooms");
export const createRoom = (input: { name: string; capacity: number; note?: string; isCabin?: boolean }) =>
  adminApi<Room>("/rooms", { method: "POST", body: JSON.stringify(input) });
export const updateRoom = (id: number, input: Partial<{ name: string; capacity: number; note: string; isActive: boolean; isCabin: boolean }>) =>
  adminApi<Room>(`/rooms/${id}`, { method: "PATCH", body: JSON.stringify(input) });

// ---- Moliya ----

/** To'lov usuli kaliti: `cash`, `card`, `transfer` yoki qo'shilgan usul (`m1`...). Nomlari `payment_methods` jadvalida. */
export type PaymentMethod = string;
export type PaymentMethodItem = { key: string; label: string; active: boolean };
export const getPaymentMethods = () => adminApi<PaymentMethodItem[]>("/finance/payment-methods");
export const createPaymentMethod = (label: string) =>
  adminApi<PaymentMethodItem>("/finance/payment-methods", { method: "POST", body: JSON.stringify({ label }) });
export const updatePaymentMethod = (key: string, input: Partial<{ label: string; active: boolean }>) =>
  adminApi<PaymentMethodItem>(`/finance/payment-methods/${key}`, { method: "PATCH", body: JSON.stringify(input) });

export type MonthPlan = { percentKind?: "average" | "total"; parts?: { course: PlanPart; book: PlanPart; project: PlanPart }; month: string; plan: number; students: number; income: number; collected: number; percent: number; reward: number; groups: number; kpiMax: number; minPercent: number; kpiNow: number; kpiCurrency: "UZS" | "USD"; kpiUsdRate: number };
export const getMonthPlan = (month?: string) => adminApi<MonthPlan>(`/finance/plan${month ? `?month=${month}` : ""}`);
type PlanPart = { expected: number; paid: number };
/** Har moliyachining oylik plani: kurs, kitob, 2+6 o'quvchi qismi. `percent` null — rejasi yo'q. */
export type AccountantPlanRow = { userId: number; fullName: string; filialName: string; course: PlanPart; book: PlanPart; project: PlanPart; expected: number; paid: number; percent: number | null };
export type AccountantsPlan = { month: string; rows: AccountantPlanRow[]; average: number };
export const getAccountantsPlan = (month?: string) => adminApi<AccountantsPlan>(`/finance/plan/accountants${month ? `?month=${month}` : ""}`);
export type CoursePrice = { course: string; price: number };
export const getCoursePrices = () => adminApi<CoursePrice[]>("/finance/course-prices");
export const saveCoursePrices = (items: CoursePrice[]) =>
  adminApi<CoursePrice[]>("/finance/course-prices", { method: "PUT", body: JSON.stringify({ items }) });

export interface Payment {
  id: number;
  filialId?: number;
  studentId: string;
  studentName: string;
  groupId: number | null;
  groupName: string | null;
  amount: number;
  method: PaymentMethod;
  paidAt: string;
  note: string;
  createdAt: string;
  receiptUrl: string | null;
  createdByName: string | null;
}

export interface Expense {
  id: number;
  filialId?: number;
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
export const createExpense = (input: { category: string; amount: number; spentAt?: string; note?: string; receiptUrl?: string; method?: "cash" | "card" }) =>
  adminApi<Expense>("/finance/expenses", { method: "POST", body: JSON.stringify(input) });
export const updatePayment = (id: number, input: { amount?: number; method?: string; paidAt?: string; note?: string }) =>
  adminApi<Payment>(`/finance/payments/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const updateExpense = (id: number, input: { category?: string; amount?: number; spentAt?: string; note?: string }) =>
  adminApi<Expense>(`/finance/expenses/${id}`, { method: "PATCH", body: JSON.stringify(input) });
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
export interface MyPay {
  month: string;
  salary: number;
  kpi: number;
  payroll: { month: string; base: number; net: number; status: string; deductions: number; adjustments: number; attendanceBonus?: number } | null;
  payouts?: Array<{ kind: "advance" | "salary"; amount: number; method: "cash" | "card"; createdAt: string }>;
}
export const getMyPay = () => adminApi<MyPay>("/users/me/pay");

// ---- Rahbar (CEO) bosh sahifasi ----

export interface BookEconomicsRow {
  id: number; title: string; active: boolean; buyPrice: number; salePrice: number;
  boughtQty: number; boughtCost: number; soldQty: number; revenue: number; collected: number; cogs: number;
  profit: number; margin: number | null; stockQty: number; stockCost: number; stockSale: number; neverSold: boolean; idle: boolean;
}
export interface BookEconomics {
  range: { from: string; to: string };
  /** false: bitta filial ko'rinishida olish va qoldiq (markaziy) hisoblanmaydi. */
  central: boolean;
  totals: {
    boughtQty: number; boughtCost: number; soldQty: number; revenue: number; collected: number; cogs: number; profit: number; margin: number | null;
    stockQty: number; stockCost: number; stockSale: number; idleCount: number; supplierPaid: number | null; supplierOwed: number | null;
  };
  books: BookEconomicsRow[];
  /** Sotilmay qolgan kitoblar qayerda: ombor va filiallar. */
  places: { id: string; name: string; qty: number; titles: number; cost: number; sale: number }[];
}
export const getBookEconomics = (from: string, to: string) => adminApi<BookEconomics>(`/reports/books${range(from, to)}`);

export interface ExpenseStats {
  range: { from: string; to: string };
  total: number; count: number;
  /** Shu davrda tushgan pul (kurs + kitob) va xarajatdan keyin qolgani. */
  income: number; left: number;
  /** Kim qancha xarajat yozgani. */
  byAuthor: { name: string; count: number; amount: number }[];
  categories: { label: string; count: number; amount: number; share: number | null }[];
  top: { id: number; date: string; category: string; note: string; amount: number }[];
  months: { month: string; amount: number; income: number }[];
  byFilial: { id: number; name: string; amount: number }[];
}
export const getExpenseStats = (from: string, to: string) => adminApi<ExpenseStats>(`/reports/expenses${range(from, to)}`);

export interface CeoOverview {
  /** income = kurs + kitob to'lovlari; balance = income − xarajat − xodim oyligi − KPI. */
  series: { month: string; course: number; book: number; income: number; expenses: number; payroll: number; kpi: number; balance: number; students: number }[];
  students: { active: number; funnel: { status: string; count: number }[] };
  groups: { groups: number; seats: number; filled: number };
  attendance: { rate: number | null; prevRate: number | null; avgGrade: number | null; prevAvgGrade: number | null };
  debt: { debtors: number; total: number };
  /** O'tgan oyning xuddi shu kunigacha bo'lgan tushum va yangi o'quvchilar. */
  prevSameDay: { income: number; students: number };
  /** Shu oy rejasi: o'quvchilardan kutilgan oylik to'lov va shu oy tushgan kurs to'lovlari. */
  plan: { expected: number; collected: number };
  /** Baholanmagan imtihon topshirishlari (filialga bog'lanmagan, faqat "Barcha filiallar"da; aks holda null). */
  exams: { ungraded: number; aiFailed: number } | null;
  charts: {
    /** Shu oy kunma-kun tushgan kurs to'lovlari. */
    daily: { date: string; amount: number }[];
    /** Oxirgi 12 oyda ro'yxatdan o'tgan yangi o'quvchilar. */
    intakeHistory: { month: string; count: number }[];
  };
}

export const getCeoOverview = () => adminApi<CeoOverview>("/reports/ceo");

// ---- Analitika ----

export type AnalyticsPart = { label: string; count: number; amount?: number };
export interface Analytics {
  /** Bir nechta filial ko'rinib turganda filiallar solishtiruvi (aks holda bo'sh). */
  filials?: {
    id: number; name: string; income: number; expenses: number; students: number; groups: number;
    attendanceRate: number | null; attendanceTotal: number; debt: number; debtors: number; seats: number; filled: number;
    /** Filial foydasi: tushum − xarajat − oyliklar − KPI (kitob tannarxi markaziy, ayrilmaydi). */
    profit?: number;
  }[];
  range: { from: string; to: string; days: number; grain: "day" | "week" | "month"; prevFrom: string; prevTo: string };
  money: {
    course: number; book: number; expenses: number; payroll: number; kpi: number;
    /** O'qituvchilar va support oyligi (dars formulasi) va davrda nashriyotdan olingan kitoblar narxi. */
    teacherPay: number; supportPay: number; bookCost: number;
    prev: { course: number; book: number; expenses: number; payroll: number; kpi: number; teacherPay: number; supportPay: number; bookCost: number };
    payments: number; prevPayments: number;
    series: { date: string; course: number; book: number; expenses: number; payroll: number; kpi: number }[];
    byMethod: { method: string; count: number; amount: number }[];
    bySubject: Required<AnalyticsPart>[];
    byBranch: Required<AnalyticsPart>[];
    byCategory: Required<AnalyticsPart>[];
  };
  students: { now: number; prev: number; series: { date: string; count: number }[]; bySource: AnalyticsPart[]; byStatus: AnalyticsPart[]; bySchool: AnalyticsPart[] };
  attendance: {
    total: number; present: number; late: number; absent: number; rate: number | null; prevRate: number | null;
    grades: { lesson: number | null; homework: number | null; conduct: number | null; prevLesson: number | null };
    series: { date: string; total: number; present: number }[];
    byGroup: { label: string; total: number; present: number; grade: number | null }[];
  };
  applications: { now: number; prev: number; byCourse: { label: string; count: number; accepted: number }[] };
  debt: { debtors: number; total: number };
  groups: { label: string; capacity: number; filled: number }[];
  extra: {
    money: {
      avgPayment: number; maxPayment: number;
      topExpenses: { id: number; date: string; category: string; note: string; amount: number }[];
      sizes: { label: string; lo: number; count: number; amount: number }[];
      byWeekday: { dow: number; course: number; book: number; count: number }[];
      history: { month: string; course: number; book: number; expenses: number; payroll: number; kpi: number }[];
      topGroups: { label: string; count: number; amount: number }[];
      collection: { expected: number; collected: number };
      debtBuckets: { label: string; lo: number; count: number; amount: number }[];
    };
    students: {
      byDistrict: AnalyticsPart[]; bySubject: AnalyticsPart[]; byMedium: AnalyticsPart[]; byTime: AnalyticsPart[]; byGoal: AnalyticsPart[];
      exams: { label: string; count: number; percent: number }[];
      cohort: { registered: number; tested: number; grouped: number };
      sourceConv: { label: string; count: number; grouped: number }[];
      history: { month: string; count: number }[];
    };
    learning: {
      lessons: number;
      gradeDist: { grade: number; count: number }[];
      byWeekday: { dow: number; total: number; present: number }[];
      byTeacher: { label: string; lessons: number; total: number; present: number; grade: number | null }[];
      atRisk: { label: string; group: string; absent: number; total: number }[];
    };
    applications: { byStatus: AnalyticsPart[]; series: { date: string; count: number }[] };
    team: { usersByRole: AnalyticsPart[] };
  };
}

/** "Butun davr": markazda birinchi ma'lumot yozilgan kun. */
export const getFirstDate = () => adminApi<{ date: string }>("/reports/first-date");
export const getAnalytics = (from: string, to: string) =>
  adminApi<Analytics>(`/reports/analytics${range(from, to)}`);

/* ---------- Imtihon varaqlari (savol tuzuvchi paneli) ---------- */

export type PaperKind = "mock" | "midterm" | "final" | "other";
export type PaperSkill = "general" | "listening" | "reading" | "writing" | "speaking";
export type PaperStatus = "draft" | "published" | "archived";
export type PaperQuestionKind = "mcq" | "multi" | "short" | "open";

export interface PaperQuestion {
  id?: number;
  kind: PaperQuestionKind;
  prompt: string;
  options: string[] | null;
  correctIndex: number | null;
  answer: string | null;
  points: number;
  /** PDF dan AI yuklagan savol: tuzuvchi tasdiqlamaguncha nashr qilib bo'lmaydi. */
  needsReview?: boolean;
  confidence?: number | null;
  sourcePage?: number | null;
  /** Savolga rasm (chizma, grafik, jadval): `/uploads/...`. */
  imageUrl?: string | null;
}
export interface PaperSection {
  id?: number;
  skill: PaperSkill;
  title: string;
  instructions: string;
  passage: string;
  audioUrl: string | null;
  durationMin: number | null;
  questions: PaperQuestion[];
}
export interface PaperInput {
  audience?: "student" | "staff";
  kind: PaperKind;
  /** Shablon id (`author/paperTemplates.ts`): varaq qaysi sahifada ko'rinishini belgilaydi. */
  format?: string | null;
  title: string;
  subject: string;
  description: string;
  durationMin: number | null;
  /** Xodim varag'i: o'tish foizi. Ma'muriyat o'tkazgan imtihonda shundan past natijaga jarima yoziladi. */
  passPercent?: number | null;
  sections: PaperSection[];
}
export type PaperImportStatus = "processing" | "done" | "failed";
export interface Paper extends PaperInput {
  id: number;
  status: PaperStatus;
  importStatus?: PaperImportStatus | null;
  importProgress?: string | null;
  importError?: string | null;
  sourceName?: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface PaperSummary {
  id: number;
  kind: PaperKind;
  format?: string | null;
  title: string;
  subject: string;
  description: string;
  durationMin: number | null;
  status: PaperStatus;
  importStatus?: PaperImportStatus | null;
  importProgress?: string | null;
  importError?: string | null;
  reviewCount?: number;
  updatedAt: string;
  authorName: string | null;
  sections: number;
  questions: number;
  points: number;
  skills: PaperSkill[];
}

export const getPapers = (filter: { kind?: string; subject?: string; status?: string; format?: string; audience?: "student" | "staff" } = {}) => {
  const query = new URLSearchParams(Object.entries(filter).filter(([, v]) => v) as [string, string][]).toString();
  return adminApi<PaperSummary[]>(`/exam-papers${query ? `?${query}` : ""}`);
};
export const getPaper = (id: number) => adminApi<Paper>(`/exam-papers/${id}`);
export const createPaper = (input: Partial<PaperInput>) => adminApi<Paper>("/exam-papers", { method: "POST", body: JSON.stringify(input) });
export const savePaper = (id: number, input: PaperInput) => adminApi<Paper>(`/exam-papers/${id}`, { method: "PUT", body: JSON.stringify(input) });
export const setPaperStatus = (id: number, status: PaperStatus) => adminApi<Paper>(`/exam-papers/${id}/status`, { method: "POST", body: JSON.stringify({ status }) });
export const duplicatePaper = (id: number) => adminApi<Paper>(`/exam-papers/${id}/duplicate`, { method: "POST" });
export const deletePaper = (id: number) => adminApi<{ ok: true }>(`/exam-papers/${id}`, { method: "DELETE" });
export async function importPapers(file: File): Promise<{ created: number; failed: number; errors: string[]; ids: number[] }> {
  const body = new FormData();
  body.append("file", file);
  return adminApi("/exam-papers/import", { method: "POST", body });
}

export async function importPaperPdf(file: File, meta: { title: string; subject: string; kind: PaperKind; format?: string; audioUrls?: string[] }): Promise<{ id: number; pages: number }> {
  const body = new FormData();
  body.append("file", file);
  if (meta.format) body.append("format", meta.format);
  body.append("title", meta.title);
  body.append("subject", meta.subject);
  body.append("kind", meta.kind);
  if (meta.audioUrls?.length) body.append("audioUrls", JSON.stringify(meta.audioUrls));
  return adminApi("/exam-papers/import-pdf", { method: "POST", body });
}

/** Butun papka (PDF, Word, matn) bitta varaqqa: har fayl o'z bo'limiga, javoblar kaliti va audio fayl nomi bo'yicha ulanadi. */
export async function importPaperPdfs(
  files: { file: File; skill: PaperSkill; role?: "questions" | "key" }[],
  meta: { title: string; subject: string; kind: PaperKind; format?: string; audioUrls?: string[]; audioMap?: Array<string | null>; audience?: "student" | "staff" },
): Promise<{ id: number; pages: number; files: number }> {
  const body = new FormData();
  if (meta.audience) body.append("audience", meta.audience);
  for (const { file } of files) body.append("files", file);
  body.append("skills", JSON.stringify(files.map((item) => item.skill)));
  body.append("roles", JSON.stringify(files.map((item) => item.role ?? "questions")));
  if (meta.audioMap?.some(Boolean)) body.append("audioMap", JSON.stringify(meta.audioMap));
  if (meta.format) body.append("format", meta.format);
  body.append("title", meta.title);
  body.append("subject", meta.subject);
  body.append("kind", meta.kind);
  if (meta.audioUrls?.length) body.append("audioUrls", JSON.stringify(meta.audioUrls));
  return adminApi("/exam-papers/import-pdfs", { method: "POST", body });
}

// ---- O'quvchi do'koni (sovg'alar) ----

export interface ShopItemAdmin {
  id: number;
  title: string;
  description: string;
  costCoins: number;
  imageUrl: string | null;
  category: string;
  /** null — cheklanmagan */
  stock: number | null;
  isActive: boolean;
  sortOrder: number;
  purchaseCount: number;
}

export type ShopItemInput = {
  title: string;
  description: string;
  costCoins: number;
  category: string;
  stock: number | null;
  imageUrl: string;
  isActive: boolean;
};

export const getShopItems = () => adminApi<ShopItemAdmin[]>("/shop-items");
export const createShopItem = (input: ShopItemInput) =>
  adminApi<ShopItemAdmin>("/shop-items", { method: "POST", body: JSON.stringify(input) });
export const updateShopItem = (id: number, input: Partial<ShopItemInput>) =>
  adminApi<ShopItemAdmin>(`/shop-items/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteShopItem = (id: number) =>
  adminApi<{ removed: boolean; archived: boolean }>(`/shop-items/${id}`, { method: "DELETE" });
// ---- Psixologik so'rovnoma savollari ----

export type PsychCategory = "family" | "study" | "character";
export const PSYCH_CATEGORY_LABEL: Record<PsychCategory, string> = {
  family: "Oila va uy şaroiti",
  study: "Öqiş odatlari",
  character: "Xarakter va muloqot",
};
export type PsychOption = { text: string; flag?: boolean };
export type PsychQuestionAdmin = {
  id: number;
  key: string;
  category: PsychCategory;
  prompt: string;
  options: PsychOption[];
  position: number;
  isActive: boolean;
};
export type PsychQuestionInput = { category: PsychCategory; prompt: string; options: PsychOption[]; isActive?: boolean };
/** O'quvchiga ko'rsatiladigan savol (bayroqlarsiz). */
export type PsychQuestionPublic = { id: string; category: PsychCategory; prompt: string; options: string[] };

export const getPsychQuestions = () => adminApi<PsychQuestionPublic[]>("/psych-questions");
export const getPsychQuestionsAdmin = () => adminApi<PsychQuestionAdmin[]>("/psych-questions/admin");
export const createPsychQuestion = (input: PsychQuestionInput) =>
  adminApi<PsychQuestionAdmin>("/psych-questions", { method: "POST", body: JSON.stringify(input) });
export const updatePsychQuestion = (id: number, input: Partial<PsychQuestionInput>) =>
  adminApi<PsychQuestionAdmin>(`/psych-questions/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const movePsychQuestion = (id: number, direction: "up" | "down") =>
  adminApi<unknown>(`/psych-questions/${id}/move`, { method: "POST", body: JSON.stringify({ direction }) });
export const deletePsychQuestion = (id: number) => adminApi<unknown>(`/psych-questions/${id}`, { method: "DELETE" });


export type PayStatus = "paid" | "partial" | "unpaid";
/** `nofee`: guruhda narx qo'yilmagan, `project`: 2+6 o'quvchisi (puli Davlat loyihalari bo'limida). */
export type StudentPayStatus = PayStatus | "nofee" | "project";
export interface GroupStatusStudent { studentId: string; fullName: string; phone: string; expected: number; paid: number; status: StudentPayStatus }
export interface GroupStatus {
  groupId: number; name: string; subject: string; teacher: string; expected: number; paid: number;
  paidCount: number; partialCount: number; unpaidCount: number; otherCount?: number; students: GroupStatusStudent[];
}
/** Guruhlar bo'yicha shu oy kim to'lagan, kim to'lamagan (period: YYYY-OO). */
export const getGroupStatus = (period: string) =>
  adminApi<{ period: string; groups: GroupStatus[]; expected: number; paid: number }>(`/finance/group-status?period=${encodeURIComponent(period)}`);

export interface PayrollStudent { studentId: string; fullName: string; fee: number; pct: number; share: number; perLesson: number; attended: number; missed: number }
export interface PayrollGroup { groupId: number; name: string; fee: number; share: number; students: PayrollStudent[] }
export interface PayoutInfo { amount: number; paidAt: string; paidByName: string | null }
export interface PayrollTeacher { userId: number; fullName: string; share: number; studentCount: number; attended: number; missed: number; groups: PayrollGroup[]; paid?: PayoutInfo | null }
/** O'qituvchi oyliklari: o'quvchilar kelishilgan narxining foizi (faqat superadmin). */
export const getTeacherPayroll = (period: string) =>
  adminApi<{ period: string; teachers: PayrollTeacher[]; total: number; supports: PayrollTeacher[]; supportTotal: number }>(`/finance/teacher-payroll?period=${encodeURIComponent(period)}`);
/** Oylik to'landi belgisi (summa serverdagi hisobdan olinadi). */
export const markTeacherPaid = (period: string, userId: number, kind: "teacher" | "support") =>
  adminApi<{ ok: boolean; amount: number }>("/finance/teacher-payroll/paid", { method: "POST", body: JSON.stringify({ period, userId, kind }) });
export const unmarkTeacherPaid = (period: string, userId: number, kind: "teacher" | "support") =>
  adminApi<{ ok: boolean }>(`/finance/teacher-payroll/paid?period=${period}&userId=${userId}&kind=${kind}`, { method: "DELETE" });
export const setTeacherShare = (groupId: number, studentId: string, pct: number) =>
  adminApi<{ pct: number }>(`/finance/teacher-payroll/groups/${groupId}/students/${studentId}`, { method: "PUT", body: JSON.stringify({ pct }) });

/** Yoshulli bosh ekrani: bugungi va shu oygi sotuv, saqlab qolish va guruhlar (tanlangan filial). */
export interface DailyControl {
  sales: { today: { leads: number; came: number; paid: number }; month: { leads: number; came: number; paid: number }; pool: number; due?: number; missed?: number; noAnswer?: number };
  groups: { active: number; seats: number; filled: number; waiting: number; waitingStudents: number };
  retention: { total: number; retained: number; percent: number | null; threshold: number; passed: boolean } | null;
}
export const getDailyControl = () => adminApi<DailyControl>("/reports/daily");
