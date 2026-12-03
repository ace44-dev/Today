const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

const TOKEN_KEY = 'today_student_token';
const USER_KEY = 'today_student_user';

export interface StudentUser {
  id: number;
  fullName: string;
  grade: string;
  role: 'student';
}

export interface StudentProfile {
  id: number;
  fullName: string;
  grade: string;
  admissionLevel: string;
  groupId: number;
  groupName: string;
  schedule: Array<{ day_of_week: number; start_time: string; end_time: string }>;
  schoolName: string;
  filialName: string;
  coins: number;
  streak: number;
  averageGrade: number | null;
  leaderboard: LeaderboardEntry[];
}

export interface LeaderboardEntry {
  fullName: string;
  averageGrade: string | null;
  attended: number;
}

export interface StudentDashboard {
  student: { id: number; fullName: string; grade: string; groupName: string; schoolName: string };
  coins: number;
  streak: number;
  recentGrades: Array<{
    lessonDate: string;
    topic: string;
    groupName: string;
    lessonGrade: number | null;
    homeworkGrade: number | null;
    conductGrade: number | null;
    attendance: string;
  }>;
  leaderboard: LeaderboardEntry[];
  upcomingLessons: Array<{ id: number; lessonDate: string; topic: string; homework: string; hasHomework: boolean }>;
}

export interface HomeworkItem {
  lessonId: number;
  lessonDate: string;
  topic: string;
  homework: string;
  submissionStatus: 'pending' | 'approved' | 'rejected' | null;
  submissionAnswer: string | null;
  reviewNote: string | null;
}

export interface ShopData {
  coins: number;
  items: Array<{ id: number; title: string; description: string; costCoins: number }>;
  purchases: Array<{ id: number; costCoins: number; createdAt: string; title: string; description: string }>;
}

export function getStudentToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getStudentUser(): StudentUser | null {
  const raw = sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw) as StudentUser; } catch { return null; }
}

export function isStudentLoggedIn(): boolean {
  return Boolean(getStudentToken() && getStudentUser());
}

export function logoutStudent(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) };
  if (auth) {
    const token = getStudentToken();
    if (!token) throw new Error('O‘quvchi hisobi bilan kiring.');
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray((payload as { message?: string[] }).message)
      ? (payload as { message: string[] }).message.join(' ')
      : (payload as { message?: string }).message;
    if (response.status === 401) logoutStudent();
    throw new Error(message || 'So‘rovni bajarib bo‘lmadi.');
  }
  return payload as T;
}

export async function loginStudent(accessCode: string, password: string) {
  const result = await request<{
    accessToken: string;
    user: StudentUser;
  }>('/student/login', {
    method: 'POST',
    body: JSON.stringify({ accessCode, password }),
  }, false);
  sessionStorage.setItem(TOKEN_KEY, result.accessToken);
  sessionStorage.setItem(USER_KEY, JSON.stringify(result.user));
  return result;
}

export const getStudentMe = () => request<StudentProfile>('/student/me');
export const getStudentDashboard = () => request<StudentDashboard>('/student/dashboard');
export const getStudentHomework = () => request<{ homework: HomeworkItem[] }>('/student/homework');
export const submitHomework = (lessonId: number, answer: string) =>
  request<{ saved: boolean; status: string; coinsAwarded: number }>(`/student/homework/${lessonId}/submit`, {
    method: 'POST', body: JSON.stringify({ answer }),
  });
export const getStudentShop = () => request<ShopData>('/student/shop');
export const buyShopItem = (itemId: number) =>
  request<{ bought: boolean; title: string; coinsLeft: number }>('/student/shop/buy', {
    method: 'POST', body: JSON.stringify({ itemId }),
  });
