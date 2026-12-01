const API_BASE = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

import { adminApi } from "./adminApi";
import type { StudentForm } from "../qabul/student";
import { qabulRequest, submitQabulRequest } from "./qabulAuth";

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

export function submitStudentIntake(input: StudentForm) {
	return submitQabulRequest<{ id: string; saved: boolean }>("/students", input);
}

export type StudentTestResultInput = {
  subject: string;
  score: number;
  total: number;
  reached_level: number;
};

export type ExaminerQueueStudent = {
  id: string;
  fullName: string;
  phone: string;
  grade: string;
  subjects: string[];
  examStatus: 'waiting' | 'assigned' | 'in_progress' | 'completed';
  tabletNumber: number | null;
  testSubject: string | null;
  testResults: StudentTestResultInput[];
  createdAt: string;
};

export type ExaminerDashboardData = {
  students: ExaminerQueueStudent[];
  tablets: Array<{
    number: number;
    online: boolean;
    lastSeenAt: string | null;
    activeStudent: { id: string; fullName: string } | null;
  }>;
};

export type TabletAssignment = {
  id: string;
  fullName: string;
  grade: string;
  subject: string;
};

export type TabletTest = {
  studentId: string;
  fullName: string;
  grade: string;
  subject: string;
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
};

export function getExaminerDashboard() {
  return qabulRequest<ExaminerDashboardData>('/students/examiner/dashboard');
}

export function startStudentTest(id: string, subject: string) {
  return submitQabulRequest<{ id: string; tabletNumber: number; subject: string; examStatus: 'assigned' }>(
    `/students/${id}/start`,
    { subject },
  );
}

export function getTabletCurrent(tabletNumber: number) {
  return qabulRequest<{ tabletNumber: number; assignment: TabletAssignment | null }>(
    `/students/tablets/${tabletNumber}/current`,
  );
}

export function getTabletTest(tabletNumber: number) {
  return qabulRequest<TabletTest>(`/students/tablets/${tabletNumber}/test`);
}

export function submitStudentTestResult(studentId: string, input: StudentTestSubmission) {
  return submitQabulRequest<StudentTestResultResponse>(`/students/${studentId}/tests`, input);
}

export const getApplications = () => adminApi<Application[]>("/applications");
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
