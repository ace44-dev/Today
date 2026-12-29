import { adminApi, adminBlob, buildQuery } from "./adminApi";

export type EmployeeStatus = "active" | "probation" | "leave" | "dismissed";
export type PayType = "monthly" | "daily" | "hourly";

export const STATUS_OPTIONS: Array<{ value: EmployeeStatus; label: string }> = [
  { value: "active", label: "Faol" },
  { value: "probation", label: "Sinov muddati" },
  { value: "leave", label: "Ta’tilda" },
  { value: "dismissed", label: "Işdan böşatilgan" },
];
export const PAY_TYPE_OPTIONS: Array<{ value: PayType; label: string }> = [
  { value: "monthly", label: "Oylik" },
  { value: "daily", label: "Kunlik" },
  { value: "hourly", label: "Soatlik" },
];

export interface EmployeeListItem {
  id: number;
  fullName: string;
  lastName: string;
  firstName: string;
  middleName: string | null;
  filialId: number | null;
  filialName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  positionId: number | null;
  positionName: string | null;
  phone: string | null;
  email: string | null;
  birthDate: string | null;
  hireDate: string | null;
  status: EmployeeStatus;
  payType: PayType;
  payAmount: number;
  userId: number | null;
  shiftId: number | null;
  shiftName: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  shiftCustom: boolean;
  userName: string | null;
}

export interface EmployeeCard extends EmployeeListItem {
  gender: "male" | "female" | null;
  passportSeries: string | null;
  pinfl: string | null;
  address: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  education: string | null;
  notes: string | null;
  dismissedAt: string | null;
  dismissedReason: string | null;
  /** Yuz namunasi yuklanganmi (namunasiz xodim davomat qila olmaydi) va nechta rasm. */
  hasFace?: boolean;
  faceSamples?: number;
  /** Namunani kim yuklagan: HR yoki xodimning o'zi (Mini App). */
  faceSource?: "hr" | "self" | null;
}

export type EmployeeInput = Partial<Omit<EmployeeCard, "id" | "fullName" | "filialName" | "departmentName" | "positionName" | "userName" | "hasFace" | "faceSamples" | "faceSource">>;

export interface EmployeeStats { total: number; active: number; probation: number; leave: number; dismissed: number; probationDone?: number }
export interface HrDepartment { id: number; name: string; employeeCount: number; positions: Array<{ id: number; name: string; shiftId: number | null }> }
export interface LinkableUser { id: number; fullName: string; role: string; phone: string | null }

export const listEmployees = (params: { q?: string; status?: string; departmentId?: string }) =>
  adminApi<{ items: EmployeeListItem[]; stats: EmployeeStats }>(`/hr/employees${buildQuery(params)}`);
export const getEmployee = (id: number) => adminApi<EmployeeCard>(`/hr/employees/${id}`);
/** Xodim ro'yxati o'zgarganda (qabul, sinov, cho'zish) yorliqlardagi sonlar yangilansin. */
export const HR_CHANGED_EVENT = "hr:employees-changed";
const changed = <T,>(promise: Promise<T>) => promise.then((result) => { window.dispatchEvent(new Event(HR_CHANGED_EVENT)); return result; });
export const createEmployee = (body: EmployeeInput) =>
  changed(adminApi<EmployeeCard>("/hr/employees", { method: "POST", body: JSON.stringify(body) }));
export const updateEmployee = (id: number, body: EmployeeInput) =>
  changed(adminApi<EmployeeCard>(`/hr/employees/${id}`, { method: "PATCH", body: JSON.stringify(body) }));
export const getHrStructure = () => adminApi<HrDepartment[]>("/hr/structure");
export const createDepartment = (name: string) =>
  adminApi<{ id: number; name: string }>("/hr/departments", { method: "POST", body: JSON.stringify({ name }) });
export const createPosition = (departmentId: number, name: string) =>
  adminApi<{ id: number; name: string }>("/hr/positions", { method: "POST", body: JSON.stringify({ departmentId, name }) });
export const getLinkableUsers = () => adminApi<LinkableUser[]>("/hr/linkable-users");

// ---- Excel import ----
export interface HrImportedFields {
  last_name: string;
  first_name: string;
  middle_name?: string;
  filial?: string;
  department?: string;
  position?: string;
  phone?: string;
  email?: string;
  birth_date?: string;
  gender?: "male" | "female";
  passport_series?: string;
  pinfl?: string;
  hire_date?: string;
  status: EmployeeStatus;
  pay_type: PayType;
  pay_amount: number;
  address?: string;
}
export interface HrImportMappingColumn { column: number; header: string; field: string; label: string; sample: string[] }
export interface HrImportRow {
  row: number;
  fields: HrImportedFields;
  level: "ready" | "attention" | "error";
  issues: string[];
  duplicate: string | null;
  userName: string | null;
}
export interface HrImportPreview {
  mapping: HrImportMappingColumn[];
  rows: HrImportRow[];
  filials: { ours: Array<{ id: number; name: string }>; source: Array<{ source: string; count: number; filialId: number | null }> };
  summary: { total: number; ready: number; attention: number; errors: number; duplicates: number };
  ai: { mapping: boolean };
}
export interface HrImportResult { created: number; total: number; skipped: Array<{ index: number; name: string; reason: string }> }

export const HR_IMPORT_FIELD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "— Işlatilmaydi —" },
  { value: "full_name", label: "F.I.O (bitta katakda)" },
  { value: "last_name", label: "Familiya" },
  { value: "first_name", label: "Ism" },
  { value: "middle_name", label: "Otasining ismi" },
  { value: "filial", label: "Filial" },
  { value: "department", label: "Bölim" },
  { value: "position", label: "Lavozim" },
  { value: "phone", label: "Telefon" },
  { value: "email", label: "Email" },
  { value: "birth_date", label: "Tuğilgan sana" },
  { value: "gender", label: "Jins" },
  { value: "passport_series", label: "Pasport seriyasi" },
  { value: "pinfl", label: "PINFL" },
  { value: "hire_date", label: "Iş boşlagan sana" },
  { value: "status", label: "Holat" },
  { value: "pay_type", label: "Iş haqi turi" },
  { value: "pay_amount", label: "Iş haqi" },
  { value: "address", label: "Manzil" },
];

export function previewEmployeeImport(file: File, mapping?: string[]): Promise<HrImportPreview> {
  const body = new FormData();
  body.append("file", file);
  if (mapping) body.append("mapping", JSON.stringify(mapping));
  return adminApi("/hr/import/preview", { method: "POST", body });
}
export const commitEmployeeImport = (rows: Array<HrImportedFields & { filialId: number | null }>): Promise<HrImportResult> =>
  adminApi("/hr/import/commit", { method: "POST", body: JSON.stringify({ rows }) });

/* ---- Davomat, smenalar, filial joylaşuvi ---- */

export interface Shift {
  id: number; name: string; startTime: string; endTime: string; graceMin: number; workDays: number[]; isActive: boolean; employeeCount: number;
  /** Tanaffus (ovqatlanish) vaqti, bo'lmasa null. */
  breakStart: string | null; breakEnd: string | null;
  /** Kunlik vaqt: hafta kuni (1 = dushanba) → boshlanish va tugash. Ko'rsatilmagan kun umumiy vaqtni oladi. */
  dayTimes: ShiftDayTimes;
}
export type ShiftDayTimes = Record<string, { start: string; end: string }>;
export interface ShiftInput { name: string; startTime: string; endTime: string; graceMin: number; workDays: number[]; isActive?: boolean; breakStart?: string | null; breakEnd?: string | null; dayTimes?: ShiftDayTimes }
export interface FilialGeo { id: number; name: string; lat: number | null; lng: number | null; radiusM: number }

export type DayStatus = "working" | "done" | "late" | "absent" | "upcoming" | "off" | "leave" | "rejected";
export interface AttendanceItem {
  id: number; fullName: string; status: string; filialId: number | null; filialName: string | null; positionName: string | null;
  shiftName: string | null; startTime: string | null; endTime: string | null; hasShift: boolean; dayStatus: DayStatus;
  attendanceId: number | null; checkInAt: string | null; checkOutAt: string | null; lateMin: number | null; earlyLeaveMin: number | null;
  flags: string[]; suspicious: boolean; reviewStatus: "pending" | "ok" | "rejected" | null; reviewNote: string | null;
  checkInDistM: number | null; faceStatus: "match" | "mismatch" | "unsure" | "no_ref" | null; hasReference: boolean; checkInPhoto: string | null; checkOutPhoto: string | null; source: "app" | "manual" | null;
}
export interface AttendanceDay {
  date: string; isToday: boolean; summary: Record<string, number>; items: AttendanceItem[];
}

export const getAttendanceDay = (date: string, filialId?: string) =>
  adminApi<AttendanceDay>(`/hr/attendance/day${buildQuery({ date, filialId })}`);
export function uploadEmployeeFace(employeeId: number, photos: Blob[]) {
  const body = new FormData();
  photos.forEach((photo, i) => body.append("photos", photo, `face-${i + 1}.jpg`));
  return adminApi<{ ok: boolean; photos: number }>(`/hr/attendance/employees/${employeeId}/face`, { method: "POST", body });
}
export const employeeFacePhotoPath = (employeeId: number) => `/hr/attendance/employees/${employeeId}/face-photo`;
export const resetEmployeeFace = (employeeId: number) =>
  adminApi<{ ok: boolean }>(`/hr/attendance/employees/${employeeId}/reset-face`, { method: "POST" });
export const setAttendanceReference = (id: number) =>
  adminApi<{ employeeId: number }>(`/hr/attendance/${id}/reference`, { method: "POST" });
export const reviewAttendance = (id: number, status: "ok" | "rejected", note?: string) =>
  adminApi<{ id: number }>(`/hr/attendance/${id}/review`, { method: "PATCH", body: JSON.stringify({ status, note }) });
export const manualCheck = (employeeId: number, kind: "check-in" | "check-out") =>
  adminApi<{ id: number }>(`/hr/attendance/employees/${employeeId}/${kind}`, { method: "POST" });

export const listShifts = () => adminApi<Shift[]>("/hr/attendance/shifts");
export const createShift = (body: ShiftInput) => adminApi<{ id: number }>("/hr/attendance/shifts", { method: "POST", body: JSON.stringify(body) });
export const updateShift = (id: number, body: ShiftInput) =>
  adminApi<{ id: number }>(`/hr/attendance/shifts/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const assignPositionShift = (positionId: number, shiftId: number | null) =>
  adminApi<{ updated: number }>(`/hr/attendance/positions/${positionId}/shift`, { method: "PATCH", body: JSON.stringify({ shiftId }) });
export const assignShift = (employeeId: number, shiftId: number | null, times?: { startTime: string; endTime: string }) =>
  adminApi<{ id: number }>(`/hr/attendance/employees/${employeeId}/shift`, { method: "PATCH", body: JSON.stringify({ shiftId, ...(times ?? {}) }) });

export const listFilialGeo = () => adminApi<FilialGeo[]>("/hr/attendance/filial-geo");
export const saveFilialGeo = (id: number, body: { lat: number; lng: number; radiusM: number }) =>
  adminApi<FilialGeo>(`/hr/attendance/filial-geo/${id}`, { method: "PATCH", body: JSON.stringify(body) });

// ---- Maosh sozlamalari va sinov muddati ----
export const PAY_FIELDS = ["monthlySalary", "probationDays", "probationDailyPay", "testQuestionCount", "passPercent", "maxRetries", "testIntervalDays", "latePenaltyPerMin", "lateFreeMin", "vacationDaysPerYear", "latePenaltyPerTime", "leaveFreeDaysPerMonth", "leavePenaltyPerDay", "examMinPercent", "examPenalty", "absentPenaltyPerDay", "courseExamPenalty", "lateBigAfterMin", "lateBigPenalty", "earlyPenaltyPerMin", "breakPenaltyPerMin", "noCheckoutPenalty", "permitPenaltyPerMin", "permitDayPenalty", "lessonLatePerMin", "lessonOutsidePenalty", "weeklyReviewPenalty", "taskOverduePenalty"] as const;
export type PayField = (typeof PAY_FIELDS)[number];
export type PayLayer = Record<PayField, number | null>;
/** Jarimalar sahifasidagi maydonlar (faqat superadmin). */
export const FINE_FIELDS: readonly PayField[] = ["latePenaltyPerMin", "lateFreeMin", "latePenaltyPerTime", "leaveFreeDaysPerMonth", "leavePenaltyPerDay", "examMinPercent", "examPenalty", "absentPenaltyPerDay", "courseExamPenalty", "lateBigAfterMin", "lateBigPenalty", "earlyPenaltyPerMin", "breakPenaltyPerMin", "noCheckoutPenalty", "permitPenaltyPerMin", "permitDayPenalty", "lessonLatePerMin", "lessonOutsidePenalty", "weeklyReviewPenalty", "taskOverduePenalty"];
/** Maoş va sinov sahifasidagi maydonlar. */
export const SALARY_FIELDS: readonly PayField[] = PAY_FIELDS.filter((f) => !FINE_FIELDS.includes(f));
export type PayScope = "global" | "position" | "employee";
export interface PaySettingRow extends PayLayer { id: number; scope: PayScope; refId: number | null; refName: string | null; departmentName: string | null }
export interface PaySettings { global: PaySettingRow | null; positions: PaySettingRow[]; employees: PaySettingRow[] }

export const getPaySettings = () => adminApi<PaySettings>("/hr/pay-settings");
export const savePaySettings = (scope: PayScope, refId: number | null, layer: PayLayer) =>
  adminApi<{ removed: boolean }>("/hr/pay-settings", { method: "PUT", body: JSON.stringify({ scope, refId: refId ?? undefined, ...layer }) });

// ---- Xodim sinovi ----
/** Sinov testi rejasi: yo'riqnoma darsi (mavzu) va undan nechta savol. */
export interface TestPlanItem { lessonId: number; count: number }
export interface ProbationTopic { lessonId: number; title: string; guideId: number; guideTitle: string; available: number }
export interface ProbationProgress { daysLeft: number; workedDays: number; earned: number; finished: boolean }
export interface ProbationRound { id: number; round: number; startDate: string; days: number; dailyPay: number; testPlan?: TestPlanItem[] | null; status: "active" | "hired" | "left" | "failed"; endedAt: string | null; note: string | null }
export interface ProbationPayment { id: number; probationId: number; workDate: string; amount: number; paidAt: string | null; deductedMonth: string | null }
export interface ProbationOverview {
  status: EmployeeStatus;
  effective: Record<PayField, { value: number | null; source: PayScope | null }>;
  rounds: ProbationRound[];
  payments: ProbationPayment[];
  tests: Array<{ id: number; kind: "probation" | "periodic" | "assigned" | "guide"; percent: number; level: string | null; passed: boolean; correct: number; total: number; finishedAt: string }>;
  /** Fan va til imtihonlari (mashq kirmaydi) va hali topşirilmagan tayinlashlar soni. */
  exams: Array<{ id: number; title: string; subject: string; score: number | null; maxScore: number | null; needsGrading: boolean; submittedAt: string; level: ExamLevel | null }>;
  pendingExams: number;
  totals: { earned: number; toDeduct: number; firstMonth: { net: number; shortfall: number } };
  /** Faol sinov davri: ishlagan va qolgan kun, ishlangan kunlar puli. */
  progress: ProbationProgress | null;
  /** Sinov testi uçun mavzular: nashr qilingan qabul varaqlari. */
  topics: ProbationTopic[];
}
export const getProbation = (employeeId: number) => adminApi<ProbationOverview>(`/hr/employees/${employeeId}/probation`);
export const startProbation = (employeeId: number, body: { days?: number; dailyPay?: number }) =>
  changed(adminApi<{ id: number }>(`/hr/employees/${employeeId}/probation/start`, { method: "POST", body: JSON.stringify(body) }));
export const probationAction = (employeeId: number, action: "hire" | "fail" | "leave", reason?: string) =>
  changed(adminApi<{ status: string }>(`/hr/employees/${employeeId}/probation/${action}`, { method: "POST", body: JSON.stringify({ reason }) }));
export const setProbationTestPlan = (employeeId: number, items: TestPlanItem[]) =>
  adminApi<{ total: number }>(`/hr/employees/${employeeId}/probation/test-plan`, { method: "PUT", body: JSON.stringify({ items }) });
export const extendProbation = (employeeId: number, days: number) =>
  changed(adminApi<{ days: number }>(`/hr/employees/${employeeId}/probation/extend`, { method: "POST", body: JSON.stringify({ days }) }));
export const markProbationPaid = (paymentId: number, paid: boolean) =>
  adminApi<{ id: number }>(`/hr/probation-payments/${paymentId}`, { method: "PATCH", body: JSON.stringify({ paid }) });

// ---- Xodim testlari ----
/** `A0` = birinchi darajadan ham o'tmagan. */
export const levelLabel = (level: string | null) => (level === "A0" ? "A1 dan past" : level ?? "—");
export const TEST_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type PaperStatus = "draft" | "published" | "archived";
export type PaperPurpose = "hiring" | "periodic";
export const PURPOSE_LABEL: Record<PaperPurpose, string> = { hiring: "Ishga qabul", periodic: "Davriy" };
export type QuestionKind = "mcq" | "short" | "open";
export interface TestPaper {
  id: number; departmentId: number; departmentName: string; title: string; description: string | null; status: PaperStatus;
  purpose: PaperPurpose; positionId: number | null; positionName: string | null;
  durationMin: number | null; passPercent: number | null; questionCount: number | null; updatedAt: string;
  /** Ro'yxatda savollar soni; to'liq ma'lumotda `TestPaperFull.questions` massiv. */
  questions?: number; taken?: number; avgPercent?: number | null;
}
export interface PaperQuestion { id?: number; level: string | null; text: string; options: string[]; correct: number; imageUrl: string | null; explanation: string | null; kind?: QuestionKind; answer?: string | null }
export interface TestPaperFull extends Omit<TestPaper, "questions"> { questions: Array<PaperQuestion & { id: number }> }
export interface PaperStats { taken: number; avgPercent: number | null; passRate: number | null; questions: Array<{ qid: number; shown: number; correctRate: number }> }
export interface PaperMeta { title?: string; description?: string; status?: PaperStatus; purpose?: PaperPurpose; positionId?: number | null; durationMin?: number | null; passPercent?: number | null; questionCount?: number | null }
export interface TestResult { id: number; employeeId: number; employeeName: string; departmentName: string | null; paperTitle: string | null; kind: "probation" | "periodic" | "assigned" | "guide"; percent: number; level: string | null; passed: boolean; correct: number; total: number; finishedAt: string }

export interface TestDepartment { id: number; name: string; papers: number; published: number; hiring: number; periodic: number }
export const listTestDepartments = () => adminApi<TestDepartment[]>("/hr/tests/departments");
export const listTestPapers = (params: { departmentId?: number; status?: string; purpose?: PaperPurpose }) =>
  adminApi<TestPaper[]>(`/hr/tests/papers${buildQuery({ departmentId: params.departmentId ? String(params.departmentId) : undefined, status: params.status, purpose: params.purpose })}`);
export const createTestPaper = (body: PaperMeta & { departmentId: number; title: string }) =>
  adminApi<{ id: number }>("/hr/tests/papers", { method: "POST", body: JSON.stringify(body) });
export const getTestPaper = (id: number) => adminApi<TestPaperFull>(`/hr/tests/papers/${id}`);
export const updateTestPaper = (id: number, body: PaperMeta) => adminApi<{ id: number }>(`/hr/tests/papers/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export interface ImportedTestQuestion { text: string; options: string[]; correct: number; level: string | null; explanation: string | null; needsReview: boolean }
export interface TestImportResult { questions: ImportedTestQuestion[]; skipped: number; source: "ai" | "excel"; needsReview: number }
export function importTestQuestions(file: File): Promise<TestImportResult> {
  const body = new FormData();
  body.append("file", file);
  return adminApi("/hr/tests/import", { method: "POST", body });
}
export const saveTestPaperQuestions = (id: number, questions: PaperQuestion[]) =>
  adminApi<TestPaperFull>(`/hr/tests/papers/${id}/questions`, { method: "PUT", body: JSON.stringify({ questions }) });
export const duplicateTestPaper = (id: number) => adminApi<{ id: number }>(`/hr/tests/papers/${id}/duplicate`, { method: "POST" });
export const deleteTestPaper = (id: number) => adminApi<{ id: number }>(`/hr/tests/papers/${id}`, { method: "DELETE" });
export interface GradingQueueItem { id: number; employeeId: number; employeeName: string; departmentName: string | null; paperTitle: string | null; kind: "probation" | "periodic" | "assigned"; finishedAt: string; openCount: number }
export interface GradingDetail { id: number; status: string; employeeName: string; paperTitle: string | null; open: Array<{ index: number; text: string; imageUrl: string | null; rubric: string | null; answer: string | null }> }
export const listGradingQueue = () => adminApi<GradingQueueItem[]>("/hr/tests/grading");
export const getGradingDetail = (id: number) => adminApi<GradingDetail>(`/hr/tests/grading/${id}`);
export const submitGrading = (id: number, grades: Array<{ index: number; score: number; comment?: string }>) =>
  adminApi<{ id: number; percent: number; passed: boolean }>(`/hr/tests/grading/${id}`, { method: "POST", body: JSON.stringify({ grades }) });
export const getTestPaperStats = (id: number) => adminApi<PaperStats>(`/hr/tests/papers/${id}/stats`);
export const listTestResults = (employeeId?: number) =>
  adminApi<TestResult[]>(`/hr/tests/results${buildQuery({ employeeId: employeeId ? String(employeeId) : undefined, limit: "100" })}`);

// ---- Ishga kirish arizalari ----
export type ApplicationStatus = "new" | "review" | "invited" | "rejected";
export interface HrApplication {
  id: number; fullName: string; phone: string; birthDate: string | null; education: string | null; experience: string | null; about: string | null;
  status: ApplicationStatus; note: string | null; employeeId: number | null; createdAt: string;
  filialId: number; filialName: string; departmentId: number | null; departmentName: string | null;
  /** Vakansiya anketasidagi lavozim va javoblar (eski oddiy arizalarda null). */
  position: string | null; answers: { section: string; label: string; value: string }[] | null;
}
export const listApplications = (params: { status?: string; q?: string }) =>
  adminApi<{ items: HrApplication[]; stats: Record<ApplicationStatus, number> }>(`/hr/applications${buildQuery(params)}`);
export const updateApplication = (id: number, body: { status?: "new" | "review" | "rejected"; note?: string }) =>
  adminApi<{ id: number }>(`/hr/applications/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const inviteApplication = (id: number, positionId?: number) =>
  adminApi<{ employeeId: number; probationStarted: boolean }>(`/hr/applications/${id}/invite`, { method: "POST", body: JSON.stringify({ positionId }) });

// ---- Xodim oyi (davomat) ----
export interface EmployeeMonthDay { date: string; checkInAt: string | null; checkOutAt: string | null; lateMin: number; earlyLeaveMin: number; workedMin: number; flags: string[]; reviewStatus: string | null }
export interface EmployeeMonth {
  month: string; today: string; since: string; days: EmployeeMonthDay[];
  summary: { plannedDays: number; presentDays: number; lateDays: number; absentDays: number; lateMinutes: number; workedMinutes: number };
}
export const getEmployeeMonth = (employeeId: number, month: string) =>
  adminApi<EmployeeMonth>(`/hr/attendance/employees/${employeeId}/month${buildQuery({ month })}`);

// ---- Ta'til so'rovlari va oylik hisob ----

export type LeaveKind = "vacation" | "sick" | "day_off" | "unpaid" | "early_leave" | "late_arrival";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";
export const LEAVE_KINDS: Array<{ value: LeaveKind; label: string; paid: boolean }> = [
  { value: "vacation", label: "Yillik ta’til", paid: true },
  { value: "sick", label: "Kasallik", paid: true },
  { value: "day_off", label: "Dam olish kuni", paid: true },
  { value: "unpaid", label: "Haqsiz ta’til", paid: false },
  { value: "early_leave", label: "Erta ketiş (ruxsat)", paid: true },
  { value: "late_arrival", label: "Kech keliş (ruxsat)", paid: true },
];
export interface HrLeave {
  id: number; employeeId: number; fullName: string; filialName: string | null; positionName: string | null;
  kind: LeaveKind; dateFrom: string; dateTo: string; days: number; reason: string | null; status: LeaveStatus;
  decisionNote: string | null; createdAt: string;
  timeAt?: string | null; managerStatus?: "pending" | "approved" | "rejected" | null; managerNote?: string | null; managerName?: string | null; decidedByName?: string | null;
}
export const listLeaves = (params: { status?: string }) =>
  adminApi<{ items: HrLeave[]; counts: Partial<Record<LeaveStatus, number>> }>(`/hr/leaves${buildQuery(params)}`);
export const decideLeave = (id: number, body: { decision: "approved" | "rejected"; note?: string }) =>
  adminApi<{ id: number }>(`/hr/leaves/${id}/decide`, { method: "POST", body: JSON.stringify(body) });
export const createLeave = (body: { employeeId: number; kind: LeaveKind; dateFrom: string; dateTo: string; reason?: string; timeAt?: string }) =>
  adminApi<{ id: number }>(`/hr/leaves`, { method: "POST", body: JSON.stringify(body) });

export type PayrollStatus = "draft" | "approved" | "paid";
export interface PayrollRow {
  id: number; employeeId: number; fullName: string; filialName: string | null; positionName: string | null;
  base: number; baseFull?: number | null; plannedDays: number; presentDays: number; paidLeaveDays: number; unpaidLeaveDays: number; absentDays: number;
  lateMin: number; dayRate: number; absentDeduction: number; unpaidDeduction: number; lateDeduction: number;
  lateTimes?: number; leaveExtraDays?: number; leaveFine?: number; examFails?: number; examFine?: number; absentFine?: number; courseFails?: number; courseFine?: number; earlyMin?: number; earlyFine?: number; breakLateMin?: number; breakFine?: number; noCheckoutDays?: number; noCheckoutFine?: number; permitMin?: number; permitDays?: number; permitFine?: number; attendancePct?: number | null; attendanceBonus?: number; probationDeduction: number;
  adjustmentsTotal: number; net: number; status: PayrollStatus; paidAt: string | null;
}
export interface PayrollList { month: string; items: PayrollRow[]; totals: { base: number; net: number; deductions: number; bonus?: number } }
export interface PayrollAdjustment { id: number; kind: "bonus" | "deduction"; amount: number; note: string }
export const listPayroll = (month: string) => adminApi<PayrollList>(`/hr/payroll${buildQuery({ month })}`);
export const generatePayroll = (month: string) =>
  adminApi<{ month: string; calculated: number; skipped: number }>(`/hr/payroll/generate`, { method: "POST", body: JSON.stringify({ month }) });
export const getPayroll = (id: number) =>
  adminApi<{ id: number; status: PayrollStatus; month: string; adjustments: PayrollAdjustment[] }>(`/hr/payroll/${id}`);
export const addPayrollAdjustment = (id: number, body: { kind: "bonus" | "deduction"; amount: number; note: string }) =>
  adminApi<{ id: number; adjustments: PayrollAdjustment[] }>(`/hr/payroll/${id}/adjustments`, { method: "POST", body: JSON.stringify(body) });
export const removePayrollAdjustment = (id: number, adjustmentId: number) =>
  adminApi<{ id: number; adjustments: PayrollAdjustment[] }>(`/hr/payroll/${id}/adjustments/${adjustmentId}`, { method: "DELETE" });
export const approvePayroll = (id: number) => adminApi<{ id: number }>(`/hr/payroll/${id}/approve`, { method: "POST" });
export const payPayroll = (id: number) => adminApi<{ id: number }>(`/hr/payroll/${id}/pay`, { method: "POST" });

// ---- Imtihon boshlaş (xodimga varaq tayinlash) ----
export interface AssignableEmployee { id: number; name: string; departmentId: number | null; departmentName: string | null; filialName: string | null }
export interface TestAssignment {
  id: number; employeeId: number; employeeName: string; departmentName: string | null; paperTitle: string; status: "pending" | "started";
  createdAt: string; testStatus: "active" | "grading" | "done" | null; percent: number | null; passed: boolean | null;
}
export const listAssignableEmployees = (search?: string) => adminApi<AssignableEmployee[]>(`/hr/tests/assignable-employees${buildQuery({ search: search || undefined })}`);
export const listTestAssignments = () => adminApi<TestAssignment[]>("/hr/tests/assignments");
export const assignTest = (paperId: number, employeeIds: number[]) =>
  adminApi<{ created: number; skipped: number; missing: number }>("/hr/tests/assignments", { method: "POST", body: JSON.stringify({ paperId, employeeIds }) });
export const cancelTestAssignment = (id: number) => adminApi<{ ok: boolean }>(`/hr/tests/assignments/${id}`, { method: "DELETE" });

// ---- Fan va til imtihonlari (savol tuzuvchi varaqlari) ----
/** Fan o'z tizimida daraja: CEFR, IELTS band, TOPIK, Goethe, milliy sertifikat. */
export interface ExamLevel { level: string; scale: string; points: string }
export interface ExamPaperChoice { id: number; title: string; subject: string; kind: string; durationMin: number | null; skills: string[]; questions: number; authorName: string | null; unsupported: string | null }
export interface ExamAssignment {
  id: number; status: "pending" | "started" | "done" | "missed"; createdAt: string; employeeId: number; employeeName: string; paperTitle: string; subject: string;
  attemptId: number | null; attemptStatus: "in_progress" | "submitted" | null; score: number | null; maxScore: number | null; needsGrading: boolean | null; level: ExamLevel | null;
  /** Imtihon vaqti va joyi (seans bo'lsa). */
  startsAt: string | null; endsAt: string | null; place: string | null;
}
export type ExamTargetKind = "subject" | "department" | "probation" | "all";
export interface ExamSchedule { date: string; from: string; to: string; mode: "online" | "offline"; filialId?: number | null; room?: string | null }
export interface ExamRatingRow { employeeId: number; name: string; filialName: string | null; positionName: string | null; average: number; exams: number; missed: number; rank: number }
export const getExamRating = () => adminApi<{ items: ExamRatingRow[]; of: number }>("/hr/tests/exam-rating");
export const getEmployeeExamRating = (employeeId: number) =>
  adminApi<{ item: ExamRatingRow | null; of: number }>(`/hr/tests/exam-rating?employeeId=${employeeId}`);
export const listExamPapers = () => adminApi<ExamPaperChoice[]>("/hr/tests/exam-papers");
export const listExamAssignments = () => adminApi<ExamAssignment[]>("/hr/tests/exam-assignments");
export const assignExam = (paperId: number, employeeIds: number[]) =>
  adminApi<{ created: number; skipped: number }>("/hr/tests/exam-assignments", { method: "POST", body: JSON.stringify({ paperId, employeeIds }) });
export interface ExamSubjectChoice { subject: string; papers: number }
export const listExamSubjects = () => adminApi<ExamSubjectChoice[]>("/hr/tests/exam-subjects");
/** Imtihon boshlash: har xodimga fan bo'yicha tasodifiy, oldin ishlamagan varaq tushadi. */
export const assignExamRandom = (
  subject: string, employeeIds: number[], target?: { kind: ExamTargetKind; departmentId?: number }, schedule?: ExamSchedule,
) =>
  adminApi<{ created: number; skipped: number; repeated: number; total: number }>("/hr/tests/exam-assignments/random", {
    method: "POST", body: JSON.stringify({ subject, employeeIds, target, schedule }),
  });
export interface ExamResultRow {
  id: number; employeeId: number; employeeName: string; filialName: string | null; subject: string; title: string;
  score: number | null; maxScore: number | null; needsGrading: boolean; submittedAt: string; level: ExamLevel | null;
}
export interface ExamResults { items: ExamResultRow[]; summary: { total: number; graded: number; pending: number; averagePercent: number | null } }
export const listExamResults = (subject: string, q: string) =>
  adminApi<ExamResults>(`/hr/tests/exam-results?${new URLSearchParams({ ...(subject ? { subject } : {}), ...(q.trim() ? { q: q.trim() } : {}) })}`);
/** Qurilmada (planşet yoki kompyuter) HR nazoratida topşirish: boşlash, varaq, topşirish va Speaking yozuvi. */
export const startExamOnDevice = (assignmentId: number) => adminApi<{ attemptId: number }>(`/hr/tests/exam-assignments/${assignmentId}/start-device`, { method: "POST" });
export const deviceExamPaper = (attemptId: number) => adminApi<import("./examEventsApi").SittingPaper>(`/hr/tests/exam-device/${attemptId}/paper`);
export const deviceSubmitExam = (attemptId: number, answers: Record<string, number | string>) =>
  adminApi<{ saved: boolean; score: number; maxScore: number; needsGrading: boolean; openCount?: number }>(`/hr/tests/exam-device/${attemptId}/submit`, { method: "POST", body: JSON.stringify({ answers }) });
export function deviceUploadExamRecording(attemptId: number, questionId: number, audio: Blob, durationSec: number) {
  const body = new FormData();
  body.append("durationSec", String(durationSec));
  body.append("file", audio, "answer");
  return adminApi<{ saved: boolean }>(`/hr/tests/exam-device/${attemptId}/speaking/${questionId}`, { method: "POST", body });
}
export const cancelExamAssignment = (id: number) => adminApi<{ ok: boolean }>(`/hr/tests/exam-assignments/${id}`, { method: "DELETE" });

export interface ExamGradingQueueItem { id: number; employeeName: string; title: string; subject: string; submittedAt: string; score: number; maxScore: number }
export interface ExamGradingItem {
  questionId: number; sectionTitle: string; oral: boolean; prompt: string; imageUrl: string | null; points: number; answer: string; words: number;
  score: number | null; hasRecording: boolean; durationSec: number | null;
}
export interface ExamGradingSheet {
  fullName: string; title: string; score: number; maxScore: number; needsGrading: boolean; items: ExamGradingItem[];
  sections: { sectionId: number; score: number; max: number }[];
}
export interface EmployeeExam {
  id: number; title: string; subject: string; submittedAt: string; score: number; maxScore: number; needsGrading: boolean; level: ExamLevel | null;
  sections: { sectionId: number; title: string; skill: string; score: number; max: number }[];
}
export const listExamGradingQueue = () => adminApi<ExamGradingQueueItem[]>("/hr/tests/exam-grading");
export const getExamGradingSheet = (id: number) => adminApi<ExamGradingSheet>(`/hr/tests/exam-attempts/${id}`);
export const suggestExamGrades = (id: number) => adminApi<{ suggestions: { questionId: number; score: number | null; comment: string }[] }>(`/hr/tests/exam-attempts/${id}/ai-suggest`, { method: "POST" });
export const gradeExam = (id: number, scores: Record<string, number>) =>
  adminApi<{ score: number; maxScore: number; needsGrading: boolean; level: ExamLevel | null }>(`/hr/tests/exam-attempts/${id}/grade`, { method: "POST", body: JSON.stringify({ scores }) });
export const getExamRecording = (id: number, questionId: number) => adminBlob(`/hr/tests/exam-attempts/${id}/recording/${questionId}`);
export const listEmployeeExams = (employeeId: number) => adminApi<EmployeeExam[]>(`/hr/tests/employee-exams/${employeeId}`);

// ---- Bosh sahifa ----
export interface DashboardPerson { employeeId: number; fullName: string; positionName: string | null; filialName: string | null; startTime: string | null; lateMin: number | null; checkInAt: string | null }
export interface HrDashboard {
  date: string;
  /** Yuz namunasi yuklanmagan (davomat qila olmaydigan) faol va sinovdagi xodimlar. */
  noFace?: number;
  attendance: { summary: Record<string, number>; late: DashboardPerson[]; absent: DashboardPerson[] };
  leaves: { pending: number; upcoming: Array<{ id: number; fullName: string; kind: string; dateFrom: string; dateTo: string }> };
  applications: { new: number };
  probation: Array<{ employeeId: number; fullName: string; positionName: string | null; days: number; paidDays: number }>;
  tests: { grading: number; pendingAssignments: number; examsPending?: number };
  birthdays: Array<{ employeeId: number; fullName: string; date: string; inDays: number; turns: number }>;
  employees: { total: number; active: number; probation: number; leave: number };
}
export const getHrDashboard = (filialId?: string) => adminApi<HrDashboard>(`/hr/dashboard${buildQuery({ filialId })}`);

// ---- Yo'riqnoma (onlayn kurslar): darslar, dars testlari, yakuniy imtihon (xodim Telegram Mini App'da o'qiydi) ----
export type GuideAudience = "all" | "probation" | "active";
export type CourseKind = "public" | "main";
export interface QuizQuestion { text: string; options: string[]; correct: number }
export interface LessonFile { url: string; name: string }
export interface HrGuide {
  id: number; title: string; description: string | null; coverUrl: string | null; kind: CourseKind; audience: GuideAudience;
  /** Hamma xodim uchun; aks holda faqat bu bo'limni tanlagan lavozimlarga ko'rinadi. */
  forAll: boolean;
  positionId: number | null; positionName: string | null; includePositionIds: number[]; includeNames: string[];
  published: boolean; sort: number; passPercent: number | null; examQuestionCount: number | null; examDurationMin: number | null;
  examQuestionTotal: number; updatedAt: string; lessonCount: number; learners?: number; nextExam?: string | null;
}
export interface GuideLesson { id: number; sort: number; title: string; description: string | null; videoUrl: string | null; files: LessonFile[]; quiz: QuizQuestion[] }
export interface HrGuideDetail extends HrGuide { examQuestions: QuizQuestion[]; lessons: GuideLesson[] }
export interface GuideInput {
  title: string; description: string | null; coverUrl: string | null; kind: CourseKind; audience: GuideAudience;
  forAll: boolean; positionId: number | null; includePositionIds: number[]; published: boolean; sort?: number;
  passPercent: number | null; examQuestionCount: number | null; examDurationMin: number | null; examQuestions: QuizQuestion[];
}
export interface LessonInput { title: string; description: string | null; videoUrl: string | null; files: LessonFile[]; quiz: QuizQuestion[] }
export interface GuideLearner { id: number; fullName: string; status: string; filialName: string | null; positionName: string | null; done: number; quizAvg: number | null; lastActivity: string | null }
export const listGuides = () => adminApi<HrGuide[]>("/hr/guides");
export const getGuide = (id: number) => adminApi<HrGuideDetail>(`/hr/guides/${id}`);
export const createGuide = (body: GuideInput) => adminApi<HrGuideDetail>("/hr/guides", { method: "POST", body: JSON.stringify(body) });
export const updateGuide = (id: number, body: GuideInput) => adminApi<HrGuideDetail>(`/hr/guides/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const deleteGuide = (id: number) => adminApi<{ ok: boolean }>(`/hr/guides/${id}`, { method: "DELETE" });
export const addGuideLesson = (id: number, body: LessonInput) => adminApi<HrGuideDetail>(`/hr/guides/${id}/lessons`, { method: "POST", body: JSON.stringify(body) });
export const updateGuideLesson = (lessonId: number, body: LessonInput) => adminApi<HrGuideDetail>(`/hr/guides/lessons/${lessonId}`, { method: "PATCH", body: JSON.stringify(body) });
export const deleteGuideLesson = (lessonId: number) => adminApi<HrGuideDetail>(`/hr/guides/lessons/${lessonId}`, { method: "DELETE" });
export const orderGuideLessons = (id: number, ids: number[]) => adminApi<HrGuideDetail>(`/hr/guides/${id}/lessons/order`, { method: "PUT", body: JSON.stringify({ ids }) });
export const getGuideProgress = (id: number) => adminApi<GuideLearner[]>(`/hr/guides/${id}/progress`);
/** Video (MP4/WEBM, 150 MB gacha), PDF yoki rasm yuklaydi, `/uploads/...` manzilini qaytaradi. */
export const uploadGuideFile = (kind: "video" | "document" | "image" | "office", file: File) => {
  const form = new FormData();
  form.append("file", file);
  return adminApi<{ url: string; size: number; name: string }>(`/uploads/${kind}`, { method: "POST", body: form });
};

/* ---- Jarimalar tarixi (superadmin) ---- */
export type FineKind = "late" | "leave" | "exam" | "absent" | "course" | "early" | "break" | "no_checkout" | "permit" | "lesson" | "weekly_review" | "task";
export interface HrFine {
  id: number; employeeId: number; fullName: string; positionName: string | null; filialName: string | null;
  month: string; kind: FineKind; amount: number; details: string | null;
  cancelledAt: string | null; cancelReason: string | null; cancelledBy: string | null; payrollStatus: string;
}
export const listFines = (month?: string) => adminApi<HrFine[]>(`/hr/fines${month ? `?month=${month}` : ""}`);
export const cancelFine = (id: number, reason: string) => adminApi<{ ok: boolean }>(`/hr/fines/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason }) });
export const restoreFine = (id: number) => adminApi<{ ok: boolean }>(`/hr/fines/${id}/restore`, { method: "POST" });

/** Tug'ilgan kun tabrigi: `{ism}` va `{yosh}` o'rniga xodim ismi va yoshi qo'yiladi. */
export interface BirthdaySettings { enabled: boolean; template: string; sendHour: number; notifyHr: boolean }
export interface BirthdaySent { employeeId: number; fullName: string; sentAt: string; channels: string[] }
export const getBirthdaySettings = () => adminApi<BirthdaySettings>("/hr/birthdays/settings");
export const saveBirthdaySettings = (body: Partial<BirthdaySettings>) =>
  adminApi<BirthdaySettings>("/hr/birthdays/settings", { method: "PUT", body: JSON.stringify(body) });
export const getBirthdaysSent = () => adminApi<BirthdaySent[]>("/hr/birthdays/sent");
export const runBirthdays = () => adminApi<{ sent: number }>("/hr/birthdays/run", { method: "POST" });

/* ---------------- Yo'riqnoma bo'yicha imtihon (ishlab turgan xodimlar) ---------------- */
export interface GuideExamTopic { lessonId: number; title: string; guideId: number; guideTitle: string; available: number }
export interface GuideExamRow {
  id: number; title: string; passPercent: number; durationMin: number | null; startsAt: string; endsAt: string; mode: "online" | "offline";
  room: string | null; filialName: string | null; questionCount: number; total: number; done: number; passed: number; missed: number;
}
export interface GuideExamPerson {
  id: number; status: "pending" | "started" | "done" | "missed"; employeeId: number; name: string; positionName: string | null; filialName: string | null;
  percent: number | null; passed: boolean | null; correct: number | null; total: number | null; finishedAt: string | null;
}
export interface GuideExamDetail { id: number; title: string; passPercent: number; plan: Array<{ lessonId: number; count: number; title: string }>; people: GuideExamPerson[] }
export interface GuideExamInput {
  plan: Array<{ lessonId: number; count: number }>; positionIds: number[]; employeeIds: number[]; passPercent: number; durationMin: number | null;
  schedule: { date: string; from: string; to: string; mode: "online" | "offline"; filialId: number | null; room: string | null };
}
export const listGuideExamTopics = () => adminApi<GuideExamTopic[]>("/hr/guide-exams/topics");
export const listGuideExams = () => adminApi<GuideExamRow[]>("/hr/guide-exams");
export const getGuideExam = (id: number) => adminApi<GuideExamDetail>(`/hr/guide-exams/${id}`);
export const createGuideExam = (input: GuideExamInput) => adminApi<{ id: number; title: string; employees: number }>("/hr/guide-exams", { method: "POST", body: JSON.stringify(input) });
export const cancelGuideExam = (id: number) => adminApi<{ cancelled: number }>(`/hr/guide-exams/${id}`, { method: "DELETE" });
