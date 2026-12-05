import { readSharedCookie, removeSharedCookie, writeSharedCookie } from './sharedAuthCookie';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

/** `publisher` — nashriyot/tipografiya xodimi (kitoblarni bosib chiqaradi). */
export type StaffRole = 'admin' | 'manager' | 'examiner' | 'publisher' | 'author';
/**
 * `warehouse` — ombor mudiri, `branch` — filialdagi kitob buyurtmachisi.
 * Ular admin paneliga kirmaydi: har biri o'z modulida ishlaydi.
 */
export type AppRole = StaffRole | 'teacher' | 'warehouse' | 'branch' | 'tablet';

/** Admin paneliga kira oladigan rollar. */
const STAFF_ROLES: StaffRole[] = ['admin', 'manager', 'examiner', 'publisher', 'author'];
const LOGIN_ROLES: AppRole[] = [...STAFF_ROLES, 'teacher', 'warehouse', 'branch', 'tablet'];

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: AppRole;
  /** Filial xodimi uchun: u ishlaydigan filial nomi (server qaytarsa). */
  branchName?: string | null;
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

  if (!data.accessToken || !data.user || !LOGIN_ROLES.includes(data.user.role)) {
    throw new Error('Bu hisob turi bilan tizimga kirib bo‘lmadi.');
  }

  storeLoginSession(data.accessToken, data.user);

  return data as LoginResponse;
}

/** Boshqa ishonchli kirish oqimlari (masalan, Telegram WebApp) uchun umumiy sessiya saqlash. */
export function storeLoginSession(accessToken: string, user: AdminUser): void {
  sessionStorage.setItem(TOKEN_KEY, accessToken);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  writeSharedCookie(TOKEN_KEY, accessToken);
  writeSharedCookie(USER_KEY, JSON.stringify(user));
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

/** Faqat administrator (nashriyot kabi admin-only modullar uchun). */
export function isAdminLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'admin');
}

/** Admin paneliga kira oladigan istalgan xodim (admin, menejer, examiner, tipografiya). */
export function isStaffLoggedIn(): boolean {
  const role = getAdminUser()?.role;
  return Boolean(getAdminToken() && role && (STAFF_ROLES as AppRole[]).includes(role));
}

export function isTeacherLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'teacher');
}

export function isPublisherLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'publisher');
}

export function isWarehouseLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'warehouse');
}

export function isBranchLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'branch');
}

export function isTabletLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'tablet');
}

export function isExaminerLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'examiner');
}

export function getUserRole(): AppRole | null {
  return getAdminUser()?.role ?? null;
}

/** Rol bo'yicha kirgandan keyin birinchi ochiladigan sahifa (admin moduli ichida). */
export function homePathFor(role: AppRole): string {
  if (role === 'manager') return '/admin/students';
  if (role === 'examiner') return '/admin/exam';
  if (role === 'publisher') return '/admin/book-orders';
  if (role === 'author') return '/admin/questions';
  if (role === 'teacher') return '/';
  if (role === 'warehouse') return '/warehouse';
  if (role === 'branch') return '/branch';
  if (role === 'tablet') return '/tablet';
  return '/admin';
}
