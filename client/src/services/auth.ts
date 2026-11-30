import { readSharedCookie, removeSharedCookie, writeSharedCookie } from './sharedAuthCookie';

const API_URL = '/api';

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: 'admin';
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
    throw new Error(
      data.message ||
        (response.status >= 500
          ? 'Serverda xatolik. Backend va ma’lumotlar bazasini tekshiring.'
          : 'Login yoki parol noto‘g‘ri.'),
    );
  }

  if (!responseText.trim()) {
    throw new Error('Server bo‘sh javob qaytardi. Backend sozlamalarini tekshiring.');
  }

  if (!data.accessToken || data.user?.role !== 'admin') {
    throw new Error('Admin avtorizatsiyasi muvaffaqiyatsiz.');
  }

  sessionStorage.setItem(TOKEN_KEY, data.accessToken);
  sessionStorage.setItem(USER_KEY, JSON.stringify(data.user));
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
