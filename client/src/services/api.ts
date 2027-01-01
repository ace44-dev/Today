const API_BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

import { adminApi, buildQuery, type Paged, type QueryValue } from "./adminApi";
import type { StudentForm } from "../qabul/student";
import type { Completeness } from "../qabul/completeness";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message = Array.isArray(payload?.message)
      ? payload.message.join(" ")
      : payload?.message;
    throw new Error(message || `Sörov bajarilmadi (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export type ApplicationStatus = "new" | "contacted" | "accepted" | "rejected";

export interface Application {
  id: number;
  fullName: string;
  phone: string;
  type: "course" | "trial";
  status: ApplicationStatus;
  message: string | null;
  createdAt: string;
  courseId: number;
  courseTitle: string;
}

export interface ApplicationStats {
  total: number;
  new: number;
  contacted: number;
  accepted: number;
  rejected: number;
}

export interface Course {
  id: number;
  title: string;
  slug: string;
  description: string;
  category: string;
  price: string;
  durationWeeks: number;
  isActive: boolean;
  /** Yuklangan kurs rasmi (`/uploads/...`). */
  imageUrl?: string | null;
}

export type CourseInput = Omit<Course, "id">;

export const getCourses = () => request<Course[]>("/courses");
export const getAdminCourses = () => adminApi<Course[]>("/courses/admin");

export const createCourse = (input: CourseInput) =>
  adminApi<Course>("/courses", { method: "POST", body: JSON.stringify(input) });

export const updateCourse = (id: number, input: Partial<CourseInput>) =>
  adminApi<Course>(`/courses/${id}`, { method: "PATCH", body: JSON.stringify(input) });

export const deleteCourse = (id: number) =>
  adminApi<{ message: string }>(`/courses/${id}`, { method: "DELETE" });

export function submitApplication(input: {
  fullName: string;
  phone: string;
  course: string;
}) {
  return request<{ message: string; application: { id: number } }>("/applications", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** Telefon qutisi uchun qabulda so'raladi: shaxsiy telefoni bormi va darsga olib keladimi. null — so'ralmagan. */
export type PhoneAnswers = { has_phone?: boolean | null; brings_phone?: boolean | null };

export function submitStudentIntake(input: StudentForm & PhoneAnswers & { claimed_cefr?: string; preferred_times?: string[]; lead_id?: number }) {
	return adminApi<{ id: string; saved: boolean; completeness: Completeness }>("/students", { method: "POST", body: JSON.stringify(input) });
}

export const getIntakeForm = (id: string) =>
	adminApi<{ completeness: Completeness; form: StudentForm & PhoneAnswers & { preferred_times: string[] } }>(`/students/${id}/intake-form`);

/** Chala anketani to'ldirish: KPI yozilmaydi. */
export const updateStudentIntake = (id: string, input: StudentForm & PhoneAnswers & { preferred_times?: string[] }) =>
	adminApi<{ id: string; saved: boolean; completeness: Completeness }>(`/students/${id}/intake`, { method: "PATCH", body: JSON.stringify(input) });

export function findIntakeDuplicates(phone: string) {
	return adminApi<{ matches: Array<{ id: string; fullName: string; createdAt: string }> }>(`/students/intake/duplicates?phone=${encodeURIComponent(phone)}`);
}

export type StudentTestResultInput = {
  subject: string;
  score: number;
  total: number;
  reached_level: number;
  ended?: "completed" | "stopped" | "time";
};

// ---- Imtihon navbati va test (server javoblarni tekshiradi) ----

export type ExaminerQueueStudent = {
  id: string;
  fullName: string;
  phone: string;
  grade: string;
  subjects: string[];
  status: StudentStatus;
  examStatus: "waiting" | "in_progress" | "completed";
  testSubject: string | null;
  testResults: (StudentTestResultInput & { completed_at?: string })[];
  /** O'quvchi o'zini shu CEFR darajasida deydi (menejer kiritgan). */
  claimedCefr: string | null;
  /** Anketada tanlangan kurslar va ulardan aniqlangan imtihon turi (CEFR/IELTS — skill testi, qolgani — oddiy test). */
  courses: string[];
  examKind: "skills" | "standard";
  preferredTimes: string[];
  cefrOutcome: CefrOutcomeData | null;
  psychSubmitted: boolean;
  createdAt: string;
};

export type CefrOutcomeData = {
  claimed: string;
  skills: { skill: "listening" | "reading"; correct: number; total: number }[];
  confirmed: boolean;
  finishedAt: string;
};

export const saveCefrResult = (studentId: string, skills: CefrOutcomeData["skills"]) =>
  adminApi<CefrOutcomeData>(`/students/${studentId}/cefr-result`, { method: "POST", body: JSON.stringify({ skills }) });

export const saveSurvey = (studentId: string, answers: Record<string, number>) =>
  adminApi<{ saved: boolean }>(`/students/${studentId}/survey`, { method: "POST", body: JSON.stringify({ answers }) });

export type ExamQueueData = {
  students: ExaminerQueueStudent[];
};

export type ExamTest = {
  studentId: string;
  fullName: string;
  grade: string;
  subject: string;
  /** Imtihonchi belgilagan vaqt (daqiqa); null — cheksiz. */
  timeLimitMin: number | null;
  /** Har darajada minimal to'g'ri javoblar; kamroq bo'lsa test to'xtaydi. */
  minCorrect: number | null;
  /** Taymer ketayotgan bo'lsa qolgan soniyalar. */
  remainingSec: number | null;
  /** Har bosqichdagi savollar soni (bankda kam bo'lsa 15 dan kam). Eski serverda bo'lmasligi mumkin. */
  levelSizes?: number[];
  questions: Array<{ id: number; prompt: string; choices: string[] }>;
};

export type StudentTestSubmission = {
  subject: string;
  answers: number[];
};

export type StudentTestResultResponse = {
  saved: boolean;
  score: number;
  total: number;
  reached_level: number;
  ended: "completed" | "stopped" | "time";
  status: StudentStatus;
};

export function getExamQueue() {
  return adminApi<ExamQueueData>("/students/exam/queue");
}

export function startStudentTest(id: string, subject: string, options: { timeLimitMin?: number; minCorrect?: number } = {}) {
  return adminApi<{ id: string; subject: string; examStatus: "in_progress" }>(
    `/students/${id}/start`,
    { method: "POST", body: JSON.stringify({ subject, ...options }) },
  );
}

export function beginStudentTest(id: string) {
  return adminApi<{ remainingSec: number | null }>(`/students/${id}/test-begin`, { method: "POST" });
}

export function checkStudentLevel(id: string, input: StudentTestSubmission) {
  return adminApi<{ stopped: false } | { stopped: true; result: StudentTestResultResponse }>(
    `/students/${id}/test-level`,
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function getStudentTest(id: string) {
  return adminApi<ExamTest>(`/students/${id}/test`);
}

export function cancelStudentTest(id: string) {
  return adminApi<{ id: string; examStatus: string }>(`/students/${id}/cancel-test`, { method: "POST" });
}

export function submitStudentTestResult(studentId: string, input: StudentTestSubmission) {
  return adminApi<StudentTestResultResponse>(`/students/${studentId}/tests`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export const getApplications = () => adminApi<Application[]>("/applications");
export const getApplicationsFiltered = (params: Record<string, QueryValue>) =>
  adminApi<Application[]>(`/applications${buildQuery(params)}`);
export const getApplicationsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Application>>(`/applications${buildQuery(params)}`);
export const getApplicationStats = () => adminApi<ApplicationStats>("/applications/stats");

export function setApplicationStatus(id: number, status: ApplicationStatus) {
  return adminApi<Application>(`/applications/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}


export interface Schedule {
  id: number;
  courseId: number;
  courseTitle: string;
  /** 1 = dushanba ... 7 = yakshanba */
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string | null;
}

export type ScheduleInput = {
  courseId: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room?: string;
};

export const getSchedules = () => request<Schedule[]>("/schedules");
export const getAdminSchedules = () => adminApi<Schedule[]>("/schedules/admin");

export const createSchedule = (input: ScheduleInput) =>
  adminApi<Schedule>("/schedules", { method: "POST", body: JSON.stringify(input) });

export const updateSchedule = (id: number, input: Partial<ScheduleInput>) =>
  adminApi<Schedule>(`/schedules/${id}`, { method: "PATCH", body: JSON.stringify(input) });

export const deleteSchedule = (id: number) =>
  adminApi<{ message: string }>(`/schedules/${id}`, { method: "DELETE" });

// ---- O'quvchilar, imtihon, guruhlar, foydalanuvchilar ----

export type StudentStatus = "waiting" | "testing" | "tested" | "grouped";
export type DealStatus = "pending" | "agreed" | "declined";

export interface StudentTestResult {
  subject: string;
  score: number;
  total: number;
  reached_level: number;
  completed_at: string;
}

export interface StudentGroupRef {
  id: number;
  name: string;
  subject: string;
  level: number;
}

export interface Student {
  id: string;
  /** Qabul qilingan filial (umumiy rejimda belgi ko'rsatish uchun). */
  filialId?: number;
  /** So'rovnomada xodim e'tibori talab qiladigan javoblar soni. */
  psychFlags?: number;
  fullName: string;
  phone1: string;
  phone2: string;
  birthDate: string;
  district: string;
  mahalla: string;
  street: string;
  houseNo: string;
  school: string;
  grade: string;
  faculty: string;
  courses: string[];
  /** Qo'shimcha telefonlar (o'quvchi, ota, ona). */
  extraPhones: { student?: string[]; father?: string[]; mother?: string[] };
  fatherName: string;
  fatherJob: string;
  fatherPhone: string;
  motherName: string;
  motherJob: string;
  motherPhone: string;
  subjects: string[];
  medium: string;
  goal: string;
  /** Anketa qanchalik to'ldirilgani (rang uchun). */
  completeness: Completeness;
  /** Erkin belgilar (masalan "QBK") va eski hisobotdagi izoh. */
  tags?: string[];
  importNote?: string | null;
  source: string;
  status: StudentStatus;
  dealStatus?: DealStatus;
  dealNote?: string;
  /** Moliyachi suhbatda ma'lumot noto'g'ri deb belgilagan (anketa KPI'si menejerdan qaytarib olingan). */
  dataWrongAt?: string | null;
  dataWrongNote?: string | null;
  dataWrongKpi?: number | null;
  dealAt?: string | null;
  dealByName?: string | null;
  /** Suhbatda kelishilgan narx (faqat "kelishildi" bo'lsa). */
  dealPrice?: number | null;
  dealDiscountType?: "percent" | "sum" | null;
  dealDiscountValue?: number | null;
  dealMonthly?: number | null;
  dealStartDate?: string | null;
  dealFirstMonth?: number | null;
  examStatus: "waiting" | "in_progress" | "completed";
  testSubject: string | null;
  testResults: StudentTestResult[];
  createdAt: string;
  registeredByName: string | null;
  groups: StudentGroupRef[];
}

export interface StudentStats {
  total: number;
  /** Ro'yxatdan o'tganiga 24 soatdan oshgan, imtihon olinmaganlar. */
  untested: number;
  waiting: number;
  testing: number;
  tested: number;
  grouped: number;
}

/** Haftalik dars: day_of_week 1 (Dushanba) … 7 (Yakshanba), vaqt HH:MM. */
export interface GroupSlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
}

export interface Group {
  filialId?: number;
  id: number;
  name: string;
  subject: string;
  level: number;
  capacity: number;
  monthlyFee: number;
  roomId: number | null;
  roomName: string | null;
  teacherId: number | null;
  teacherName: string | null;
  managerId: number | null;
  managerName: string | null;
  accountantId: number | null;
  accountantName: string | null;
  schedule: GroupSlot[];
  isActive: boolean;
  createdAt: string;
  memberCount: number;
  /** Menejer guruhni tugatgan vaqt (natija kiritish muddati boshlanadi). */
  endedAt?: string | null;
  resultDeadline?: string | null;
  /** Birinçi marta oçilgan vaqt; null va faol emas — kutilayotgan guruh. */
  activatedAt?: string | null;
}

export interface GroupDetail extends Group {
  members: { id: string; fullName: string; phone1: string; grade: string; status: StudentStatus; joinedAt: string }[];
}

export interface GroupSuggestion {
  subject: string;
  level: number;
  groups: {
    id: number; name: string; subject: string; level: number; capacity: number; memberCount: number; pending?: boolean;
    unitsDone: number | null; unitsTotal: number; progress: number | null; levelDiff: number; nearest: boolean; warning: string | null;
  }[];
}

export type GroupInput = { name: string; subject: string; level: number; capacity?: number; roomId?: number | null; monthlyFee?: number; teacherId?: number | null; managerId?: number | null; accountantId?: number | null; schedule?: GroupSlot[]; isActive?: boolean };

export const getGroupTeachers = () => adminApi<Array<{ id: number; fullName: string }>>("/groups/teachers");

export interface GroupOwner { id: number; fullName: string; role: "manager" | "accountant"; filialId: number }
/** Guruhga biriktiriladigan faol menejerlar va moliyachilar. */
export const getGroupOwners = () => adminApi<GroupOwner[]>("/groups/owners");
/** Guruhlarga menejer/moliyachi biriktirish huquqi: superadmin yoki filial bosh menejeri. */
export const getGroupCanAssign = () => adminApi<{ canAssign: boolean }>("/groups/owners/can-assign");
/** Biriktirilmagan guruhlarni menejerlar va moliyachilar orasida teng taqsimlaydi. */
export const distributeGroupOwners = () => adminApi<{ assigned: number }>("/groups/owners/distribute", { method: "POST" });

export interface StaffUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: "superadmin" | "manager" | "examiner" | "publisher" | "teacher" | "author" | "warehouse" | "branch" | "tablet" | "yurist" | "accountant" | "support_teacher" | "hr" | "head_manager" | "chief_accountant" | "head_teacher" | "sales" | "project_manager";
  isActive: boolean;
  position: string | null;
  /** Xodim filiali (markaziy rollarda va yuristda null; yurist uchun `filialIds`). */
  filialId: number | null;
  filialName: string | null;
  filialIds: number[];
  subject: string | null;
  avatarUrl: string | null;
  lastLoginAt: string | null;
  /** Ketma-ket xato urinishlar tufayli bloklangan bo'lsa, qulf tugash vaqti. */
  lockedUntil: string | null;
  passwordChangedAt: string | null;
  /** Oylik maosh (so'm), belgilanmagan bo'lsa null. */
  monthlySalary: number | null;
  createdAt: string;
}

export const getStudents = () => adminApi<Student[]>("/students");
export const getStudentsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Student>>(`/students${buildQuery(params)}`);
export type DealCounts = { pending: number; agreed: number; declined: number };
export const getDealsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Student>>(`/students/deals${buildQuery(params)}`);
export const getDealCounts = () => adminApi<DealCounts>("/students/deals/counts");
export type DealInput = {
  decision: "agreed" | "declined";
  note?: string;
  price?: number;
  discountType?: "percent" | "sum";
  discountValue?: number;
  startDate?: string;
  firstMonth?: number;
};
export const decideDeal = (id: string, input: DealInput) =>
  adminApi<Student>(`/students/${id}/deal`, { method: "POST", body: JSON.stringify(input) });
export const markStudentDataWrong = (id: string, note: string) =>
  adminApi<Student>(`/students/${id}/data-wrong`, { method: "POST", body: JSON.stringify({ note }) });
export const getStudentStats = () => adminApi<StudentStats>("/students/stats");
export const getStudent = (id: string) => adminApi<Student>(`/students/${id}`);
export const getGroupSuggestions = (id: string) =>
  adminApi<GroupSuggestion[]>(`/students/${id}/group-suggestions`);

export const getGroups = () => adminApi<Group[]>("/groups");
export const getGroupsPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Group>>(`/groups${buildQuery(params)}`);
export const getGroup = (id: number) => adminApi<GroupDetail>(`/groups/${id}`);
export const createGroup = (input: GroupInput) =>
  adminApi<GroupDetail>("/groups", { method: "POST", body: JSON.stringify(input) });
export const updateGroup = (id: number, input: Partial<GroupInput> & { isActive?: boolean }) =>
  adminApi<GroupDetail>(`/groups/${id}`, { method: "PATCH", body: JSON.stringify(input) });
/** Hali ochilmagan, bo'sh guruhni bekor qilish. */
export const cancelPendingGroup = (id: number) => adminApi<{ ok: boolean }>(`/groups/${id}`, { method: "DELETE" });
export type StudentCredentials = { accessCode: string; password: string; fullName: string };
/** `credentials` faqat menejer qo'shganda va o'quvchi panelida hisobi hali bo'lmasa keladi (parol bir marta). */
export const addGroupMember = (groupId: number, studentId: string) =>
  adminApi<GroupDetail & { credentials: StudentCredentials | null }>(`/groups/${groupId}/members`, { method: "POST", body: JSON.stringify({ studentId }) });
export type StudentAccount = { available: boolean; accessCode: string | null; password: string | null; hasPassword: boolean };
export const getStudentAccount = (id: string) => adminApi<StudentAccount>(`/students/${id}/account`);
export const resetStudentAccount = (id: string) => adminApi<StudentCredentials>(`/students/${id}/account/reset`, { method: "POST" });
/** Guruhdan chiqarish sabablari: tahrirlanadigan ro'yxat (menejer yangisini qo'sha oladi, superadmin tahrirlaydi). */
export interface DepartureReasonItem { key: string; label: string; sort: number; isActive: boolean }
export const getDepartureReasons = () => adminApi<DepartureReasonItem[]>("/groups/departure-reasons");
export const createDepartureReason = (label: string) =>
  adminApi<DepartureReasonItem>("/groups/departure-reasons", { method: "POST", body: JSON.stringify({ label }) });
export const updateDepartureReason = (key: string, body: { label?: string; isActive?: boolean }) =>
  adminApi<DepartureReasonItem>(`/groups/departure-reasons/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify(body) });

export const removeGroupMember = (groupId: number, studentId: string, input: { reasons: string[]; note?: string }) =>
  adminApi<GroupDetail>(`/groups/${groupId}/members/${studentId}`, { method: "DELETE", body: JSON.stringify(input) });

export interface GroupDeparture {
  id: number;
  studentId: string;
  fullName: string;
  groupId: number;
  groupName: string;
  reason: string;
  reasons?: string[];
  reasonLabels?: string[];
  note: string;
  removedBy: string | null;
  at: string;
}
export interface StudentHistoryEvent {
  at: string;
  kind: "sale" | "registered" | "deal" | "group_join" | "departure" | "transfer" | "absent" | "late" | "makeup" | "topic_test" | "exam" | "payment";
  title: string;
  detail: string | null;
  by: string | null;
  contactNote?: string | null;
  makeupStatus?: "open" | "assigned" | "done" | "cancelled";
  passed?: boolean | null;
  amount?: number;
}
export interface StudentHistory {
  student: { id: string; fullName: string; status: string; filialName: string | null };
  summary: { absent: number; late: number; contacted: number; notContacted: number; makeupTotal: number; makeupDone: number; salesCalls: number; testsFailed: number; paid: number; lastPaymentAt: string | null };
  events: StudentHistoryEvent[];
}
export const getStudentHistory = (id: string) => adminApi<StudentHistory>(`/students/${id}/history`);
export interface GroupDepartures {
  days: number;
  total: number;
  byReason: Array<{ reason: string; label: string; count: number }>;
  items: GroupDeparture[];
}
export const getGroupDepartures = (days: number) => adminApi<GroupDepartures>(`/groups/departures?days=${days}`);

export const getStaffUsers = () => adminApi<StaffUser[]>("/users");
export const getStaffUsersPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<StaffUser>>(`/users${buildQuery(params)}`);
export type StaffProfileInput = { position?: string; filialId?: number | null; filialIds?: number[]; subject?: string };

export const createStaffUser = (input: { fullName: string; email: string; phone?: string; password?: string; monthlySalary?: number; role: StaffUser["role"] } & StaffProfileInput) =>
  adminApi<StaffUser & { generatedPassword?: string }>("/users", { method: "POST", body: JSON.stringify(input) });
export const resetStaffPassword = (id: number) =>
  adminApi<{ id: number; email: string; password: string }>(`/users/${id}/reset-password`, { method: "POST" });
export const updateStaffUser = (id: number, input: Partial<{ monthlySalary: number | null; fullName: string; email: string; filialId: number | null; phone: string; role: StaffUser["role"]; isActive: boolean; password: string; unlock: boolean } & StaffProfileInput>) =>
  adminApi<StaffUser>(`/users/${id}`, { method: "PATCH", body: JSON.stringify(input) });

/** O'quvchi kartasi (GET /students/:id/profile). */
export interface ProfileTestResult extends StudentTestResult {
  confirmed?: boolean;
  analysis?: {
    levels: Array<{ level: number; correct: number; total: number }>;
    topics: Array<{ topic: string; correct: number; total: number }>;
    wrong: string[];
  };
}

export interface ProfileLesson {
  date: string;
  topic: string;
  homework: string;
  groupName: string;
  attendance: "present" | "absent" | "late";
  lessonGrade: number | null;
  homeworkGrade: number | null;
  conductGrade: number | null;
  note: string;
}

export type PsychReport = {
  finishedAt: string;
  answers: { key: string; category: "family" | "study" | "character"; prompt: string; answer: string; index: number; flag: boolean }[];
};

export interface StudentProfile {
  psychReport: PsychReport | null;
  student: Omit<Student, "testResults"> & {
    testResults: ProfileTestResult[];
    claimedCefr: string | null;
    preferredTimes: string[];
    transferredIn?: boolean;
    psychSubmitted: boolean;
    cefrOutcome: {
      claimed: string;
      confirmed: boolean;
      finishedAt: string;
      skills: Array<{ skill: "listening" | "reading"; correct: number; total: number }>;
    } | null;
  };
  groups: Array<{
    id: number;
    name: string;
    subject: string;
    level: number;
    monthlyFee: number;
    schedule: GroupSlot[];
    isActive: boolean;
    joinedAt: string;
    /** Dastur: "2+6" — davlat subsidiyasi (2 oy o'quvchi, keyingi 6 oygacha Yoshlar ishlari agentligi). */
    program?: string | null;
    teacherSharePct?: number | null;
    teacherName: string | null;
    roomName: string | null;
  }>;
  attendance: {
    lessons: number;
    present: number;
    late: number;
    absent: number;
    rate: number | null;
    averages: { lesson: number | null; homework: number | null; conduct: number | null };
  };
  lessons: ProfileLesson[];
  payments: Array<{ id: number; amount: number; method: string; paidAt: string; note: string; groupName: string | null }>;
  finance: { expected: number; monthly: number; paid: number; debt: number };
}

export type JourneyStep = {
  key: "intake" | "exam" | "deal" | "group" | "firstLesson" | "firstPayment";
  label: string;
  owner: string;
  state: "done" | "current" | "waiting" | "declined";
  at: string | null;
  by: string | null;
  detail: string;
  overdue: boolean;
};
export type StudentJourney = { steps: JourneyStep[]; currentKey: JourneyStep["key"] | null };
export const getStudentJourney = (id: string) => adminApi<StudentJourney>(`/students/${id}/journey`);
export const getStudentProfile = (id: string) => adminApi<StudentProfile>(`/students/${id}/profile`);
