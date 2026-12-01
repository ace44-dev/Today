import { readSharedCookie, removeSharedCookie, writeSharedCookie } from './sharedAuthCookie';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: 'admin' | 'teacher' | 'publisher';
}

interface LoginResponse {
  accessToken: string;
  tokenType: string;
  user: AdminUser;
}

const TOKEN_KEY = 'today_admin_token';
const USER_KEY = 'today_admin_user';

export async function loginAdmin(
  email: string,
  password: string,
): Promise<LoginResponse> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
  } catch {
    throw new Error('Serverga ulanib bo‘lmadi. Backend ishga tushganini tekshiring.');
  }

  const responseText = await response.text();
  let data: { accessToken?: string; user?: AdminUser; message?: string } = {};

  if (responseText.trim()) {
    try {
      data = JSON.parse(responseText) as typeof data;
    } catch {
      // Server or proxy may return a non-JSON error response.
    }
  }

  if (!response.ok) {
    const error = new Error(
      data.message ||
        (response.status >= 500
          ? 'Serverda xatolik. Backend va ma’lumotlar bazasini tekshiring.'
          : 'Login yoki parol noto‘g‘ri.'),
    );
    Object.assign(error, { status: response.status });
    throw error;
  }

  if (!responseText.trim()) {
    throw new Error('Server bo‘sh javob qaytardi. Backend sozlamalarini tekshiring.');
  }

  if (!data.accessToken || !['admin', 'teacher', 'publisher'].includes(data.user?.role ?? '')) {
    throw new Error('Bu hisob turi bilan tizimga kirib bo‘lmadi.');
  }

  sessionStorage.setItem(TOKEN_KEY, data.accessToken);
  sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
  sessionStorage.removeItem('today_qabul_token');
  removeSharedCookie('today_qabul_token');
  writeSharedCookie(TOKEN_KEY, data.accessToken);
  writeSharedCookie(USER_KEY, JSON.stringify(data.user));

  return data as LoginResponse;
}

export function getAdminToken(): string | null {
  return sessionStorage.getItem(TOKEN_KEY) ?? readSharedCookie(TOKEN_KEY);
}

export function getAdminUser(): AdminUser | null {
  const user = sessionStorage.getItem(USER_KEY) ?? readSharedCookie(USER_KEY);

  if (!user) return null;

  try {
    return JSON.parse(user) as AdminUser;
  } catch {
    logoutAdmin();
    return null;
  }
}

export function logoutAdmin(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  removeSharedCookie(TOKEN_KEY);
  removeSharedCookie(USER_KEY);
}

export function isAdminLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'admin');
}

export function isTeacherLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'teacher');
}

export function isPublisherLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'publisher');
}
