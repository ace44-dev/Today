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
    throw new Error(message || `So‘rov bajarilmadi (${response.status})`);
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

export function submitStudentIntake(input: StudentForm & { claimed_cefr?: string; preferred_times?: string[] }) {
	return adminApi<{ id: string; saved: boolean; completeness: Completeness }>("/students", { method: "POST", body: JSON.stringify(input) });
}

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
  source: string;
  status: StudentStatus;
  dealStatus?: DealStatus;
  dealNote?: string;
  dealAt?: string | null;
  dealByName?: string | null;
  examStatus: "waiting" | "in_progress" | "completed";
  testSubject: string | null;
  testResults: StudentTestResult[];
  createdAt: string;
  registeredByName: string | null;
  groups: StudentGroupRef[];
}

export interface StudentStats {
  total: number;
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
  schedule: GroupSlot[];
  isActive: boolean;
  createdAt: string;
  memberCount: number;
}

export interface GroupDetail extends Group {
  members: { id: string; fullName: string; phone1: string; grade: string; status: StudentStatus; joinedAt: string }[];
}

export interface GroupSuggestion {
  subject: string;
  level: number;
  groups: {
    id: number; name: string; subject: string; level: number; capacity: number; memberCount: number;
    unitsDone: number | null; unitsTotal: number; progress: number | null; levelDiff: number; nearest: boolean; warning: string | null;
  }[];
}

export type GroupInput = { name: string; subject: string; level: number; capacity?: number; roomId?: number | null; monthlyFee?: number; teacherId?: number | null; schedule?: GroupSlot[] };

export const getGroupTeachers = () => adminApi<Array<{ id: number; fullName: string }>>("/groups/teachers");

export interface StaffUser {
  id: number;
  fullName: string;
  email: string;
  phone: string | null;
  role: "superadmin" | "manager" | "examiner" | "publisher" | "teacher" | "author" | "warehouse" | "branch" | "tablet" | "yurist" | "accountant" | "support_teacher";
  isActive: boolean;
  position: string | null;
  branchName: string | null;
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
export const decideDeal = (id: string, input: { decision: "agreed" | "declined"; note?: string }) =>
  adminApi<Student>(`/students/${id}/deal`, { method: "POST", body: JSON.stringify(input) });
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
export const addGroupMember = (groupId: number, studentId: string) =>
  adminApi<GroupDetail>(`/groups/${groupId}/members`, { method: "POST", body: JSON.stringify({ studentId }) });
export const removeGroupMember = (groupId: number, studentId: string) =>
  adminApi<GroupDetail>(`/groups/${groupId}/members/${studentId}`, { method: "DELETE" });

export const getStaffUsers = () => adminApi<StaffUser[]>("/users");
export const getStaffUsersPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<StaffUser>>(`/users${buildQuery(params)}`);
export type StaffProfileInput = { position?: string; branchName?: string; subject?: string };

export const createStaffUser = (input: { fullName: string; email: string; phone?: string; password?: string; monthlySalary?: number; role: StaffUser["role"] } & StaffProfileInput) =>
  adminApi<StaffUser & { generatedPassword?: string }>("/users", { method: "POST", body: JSON.stringify(input) });
export const resetStaffPassword = (id: number) =>
  adminApi<{ id: number; email: string; password: string }>(`/users/${id}/reset-password`, { method: "POST" });
export const updateStaffUser = (id: number, input: Partial<{ monthlySalary: number | null; fullName: string; phone: string; role: StaffUser["role"]; isActive: boolean; password: string; unlock: boolean } & StaffProfileInput>) =>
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
  payments: Array<{ id: number; amount: number; method: "cash" | "card" | "transfer"; paidAt: string; note: string; groupName: string | null }>;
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
