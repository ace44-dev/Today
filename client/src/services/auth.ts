import { setActiveFilial } from './filialStore';
import { readSharedCookie, removeSharedCookie, writeSharedCookie } from './sharedAuthCookie';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

/** `publisher` — nashriyot/tipografiya xodimi (kitoblarni bosib chiqaradi). */
export type StaffRole = 'superadmin' | 'manager' | 'examiner' | 'publisher' | 'yurist' | 'accountant' | 'support_teacher' | 'hr' | 'head_manager' | 'chief_accountant' | 'head_teacher' | 'sales' | 'project_manager';
/**
 * `warehouse` — ombor mudiri, `branch` — filialdagi kitob buyurtmachisi.
 * Ular admin paneliga kirmaydi: har biri o'z modulida ishlaydi.
 */
export type AppRole = StaffRole | 'author' | 'teacher' | 'warehouse' | 'branch' | 'tablet';

/** Admin paneliga kira oladigan rollar (yurist o'z `yurist.` modulida ishlaydi). */
const STAFF_ROLES: StaffRole[] = ['superadmin', 'manager', 'head_manager', 'head_teacher', 'examiner', 'publisher'];
const LOGIN_ROLES: AppRole[] = [...STAFF_ROLES, 'author', 'yurist', 'accountant', 'chief_accountant', 'support_teacher', 'hr', 'sales', 'project_manager', 'teacher', 'warehouse', 'branch', 'tablet'];

export interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  role: AppRole;
  /** Filial xodimi uchun: u ishlaydigan filial nomi (server qaytarsa). */
  branchName?: string | null;
  /** Xodim filiali (markaziy rollarda bo'sh). */
  filialId?: number | null;
  position?: string | null;
  subject?: string | null;
  /** Profil rasmi (`/uploads/...`). */
  avatarUrl?: string | null;
}

export interface LoginResponse {
  accessToken: string;
  tokenType: string;
  user: AdminUser;
}

const TOKEN_KEY = 'today_admin_token';
const USER_KEY = 'today_admin_user';

/** `identifier` — email yoki (faqat o'qituvchi uchun) telefon raqam: `@` bor bo'lsa email deb olinadi. */
export async function loginAdmin(
  identifier: string,
  password: string,
): Promise<LoginResponse> {
  let response: Response;

  try {
    response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(identifier.includes('@') ? { email: identifier.trim() } : { phone: identifier.trim() }), password }),
    });
  } catch {
    throw new Error('Serverga ulanib bölmadi. Backend işga tuşganini tekşiring.');
  }

  const responseText = await response.text();
  let data: { accessToken?: string; user?: AdminUser; message?: string | string[]; retryAfterSeconds?: number } = {};

  if (responseText.trim()) {
    try {
      data = JSON.parse(responseText) as typeof data;
    } catch {
      // Server or proxy may return a non-JSON error response.
    }
  }

  if (!response.ok) {
    const serverMessage = Array.isArray(data.message) ? data.message[0] : data.message;
    const error = new Error(
      serverMessage ||
        (response.status >= 500
          ? 'Serverda xatolik. Backend va ma’lumotlar bazasini tekşiring.'
          : 'Login yoki parol notöğri.'),
    );
    Object.assign(error, { status: response.status, retryAfterSeconds: data.retryAfterSeconds });
    throw error;
  }

  if (!responseText.trim()) {
    throw new Error('Server böş javob qaytardi. Backend sozlamalarini tekşiring.');
  }

  if (!data.accessToken || !data.user || !LOGIN_ROLES.includes(data.user.role)) {
    throw new Error('Bu hisob turi bilan tizimga kirib bölmadi.');
  }

  storeLoginSession(data.accessToken, data.user);

  return data as LoginResponse;
}

/** Planshetni imtihonchi bergan bir martalik kod bilan ulaydi (parol kiritilmaydi). */
export async function pairTabletWithCode(code: string): Promise<LoginResponse> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/tablet-pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code.trim() }),
    });
  } catch {
    throw new Error('Serverga ulanib bölmadi. Internetni tekşiring.');
  }
  let data: { accessToken?: string; user?: AdminUser; message?: string | string[] } = {};
  try {
    data = JSON.parse(await response.text()) as typeof data;
  } catch {
    /* JSON bo'lmagan javob */
  }
  if (!response.ok) {
    const message = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new Error(message || (response.status === 429 ? 'Juda köp urinish. Bir daqiqadan söng qayta urining.' : 'Kod notöğri yoki muddati ötgan.'));
  }
  if (!data.accessToken || !data.user || data.user.role !== 'tablet') throw new Error('Bu kod planşetni ulay olmadi.');
  storeLoginSession(data.accessToken, data.user);
  return data as LoginResponse;
}

/** Boshqa ishonchli kirish oqimlari (masalan, Telegram WebApp) uchun umumiy sessiya saqlash. */
export function storeLoginSession(accessToken: string, user: AdminUser): void {
  // Tanlangan filial brauzer bo'yicha umumiy: avvalgi hisobniki yangi hisobga o'tib ketmasin.
  setActiveFilial(null);
  sessionStorage.setItem(TOKEN_KEY, accessToken);
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  writeSharedCookie(TOKEN_KEY, accessToken);
  writeSharedCookie(USER_KEY, JSON.stringify(user));
}

/**
 * Umumiy cookie faqat subdomenlar orasida kirishni ko'chirish uchun. Tab uni birinchi o'qiganda
 * sessiyani o'z `sessionStorage`'iga ko'chirib oladi: keyin boshqa tabda boshqa rol (masalan yurist)
 * bilan kirilsa ham, bu tab o'z hisobida qoladi.
 */
function adoptSharedSession(): void {
  if (sessionStorage.getItem(TOKEN_KEY) && sessionStorage.getItem(USER_KEY)) return;
  const token = readSharedCookie(TOKEN_KEY);
  const user = readSharedCookie(USER_KEY);
  if (!token || !user) return;
  sessionStorage.removeItem(SIGNED_OUT_KEY);
  sessionStorage.setItem(TOKEN_KEY, token);
  sessionStorage.setItem(USER_KEY, user);
}

/**
 * Yangi kirishdan keyin boshqa modul manziliga o'tilganda `?fresh=1` qo'shiladi: o'sha manzilning
 * eski sessiyasi (masalan oldin Urganch planshet hisobi bilan kirilgan qabul sahifasi) yangi kirish bilan almashadi.
 * Aks holda `adoptSharedSession` eski sessiyani saqlab qoladi va qurilma noto'g'ri filialda qolib ketadi.
 */
export function freshSessionUrl(url: string): string {
  const target = new URL(url, window.location.href);
  target.searchParams.set('fresh', '1');
  return target.toString();
}

function adoptFreshSession(): void {
  const params = new URLSearchParams(window.location.search);
  if (params.get('fresh') !== '1') return;
  const token = readSharedCookie(TOKEN_KEY);
  const user = readSharedCookie(USER_KEY);
  if (token && user) {
    sessionStorage.removeItem(SIGNED_OUT_KEY);
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(USER_KEY, user);
  }
  params.delete('fresh');
  const query = params.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
}

/** Profil rasmi o'zgargach saqlangan sessiyadagi foydalanuvchini yangilaydi. */
export function setStoredAvatar(avatarUrl: string | null): void {
  const user = getAdminUser();
  if (!user) return;
  const next = JSON.stringify({ ...user, avatarUrl });
  sessionStorage.setItem(USER_KEY, next);
  writeSharedCookie(USER_KEY, next);
}

export function getAdminToken(): string | null {
  adoptSharedSession();
  return sessionStorage.getItem(TOKEN_KEY);
}

export function getAdminUser(): AdminUser | null {
  adoptSharedSession();
  const user = sessionStorage.getItem(USER_KEY);

  if (!user) return null;

  try {
    const parsed = JSON.parse(user) as AdminUser;
    // Eski sessiya: `admin` roli `superadmin` ga o'zgargan, token ham eskirgan — qayta kirish kerak.
    if ((parsed.role as string) === 'admin') {
      logoutAdmin();
      return null;
    }
    return parsed;
  } catch {
    logoutAdmin();
    return null;
  }
}

/** Telegram mini-ilovada sessiya tugasa yagona kirishga (`/telegram`), veb-saytda `/login` ga qaytariladi. */
export function redirectToLogin(): void {
  window.location.assign(window.location.pathname.startsWith('/telegram') ? '/telegram' : '/login');
}

const SIGNED_OUT_KEY = 'today_admin_signed_out';

adoptFreshSession();

/**
 * `intentional` — foydalanuvchi o'zi «Chiqish»ni bosdi. Shunda keyingi kirishda eski sahifaga
 * (masalan chiqilgan moduldagi `/publisher`) qaytarilmaydi; sessiya muddati tugasa esa qaytariladi.
 */
export function logoutAdmin(intentional = false): void {
  if (intentional) sessionStorage.setItem(SIGNED_OUT_KEY, '1');
  setActiveFilial(null);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
  removeSharedCookie(TOKEN_KEY);
  removeSharedCookie(USER_KEY);
  // Yoshulli boshqa panelda chiqib ketsa, saqlangan asl sessiya ham o'chadi.
  removeSharedCookie('today_origin_token');
  removeSharedCookie('today_origin_user');
}

/** Belgini o'chirmasdan o'qiydi (React dev rejimida effekt ikki marta ishlaydi). */
export function peekSignedOutFlag(): boolean {
  return sessionStorage.getItem(SIGNED_OUT_KEY) === '1';
}

/** Qo'lda chiqilganmi (belgi o'qilgach o'chadi): bo'lsa, kirishdan keyin eski manzilga qaytarilmaydi. */
export function consumeSignedOutFlag(): boolean {
  const flagged = sessionStorage.getItem(SIGNED_OUT_KEY) === '1';
  if (flagged) sessionStorage.removeItem(SIGNED_OUT_KEY);
  return flagged;
}

/** Faqat administrator (nashriyot kabi admin-only modullar uchun). */
export function isAdminLoggedIn(): boolean {
  return Boolean(getAdminToken() && getAdminUser()?.role === 'superadmin');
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

/** Menejer paneliga kiradigan rollar: menejer va bosh menejer. */
export const isManagerRole = (role: AppRole | null | undefined): boolean => role === 'manager' || role === 'head_manager';

/** Rol bo'yicha kirgandan keyin birinchi ochiladigan sahifa (admin moduli ichida). */
export function homePathFor(role: AppRole): string {
  if (role === 'manager') return '/admin/today';
  if (role === 'head_manager' || role === 'head_teacher') return '/admin/tasks';
  if (role === 'examiner') return '/admin/exam';
  if (role === 'publisher') return '/publisher';
  if (role === 'author') return '/';
  if (role === 'yurist') return '/';
  if (role === 'accountant' || role === 'chief_accountant') return '/';
  if (role === 'hr') return '/';
  if (role === 'support_teacher') return '/';
  if (role === 'sales') return '/';
  if (role === 'project_manager') return '/';
  if (role === 'teacher') return '/';
  if (role === 'warehouse') return '/warehouse';
  if (role === 'branch') return '/branch';
  if (role === 'tablet') return '/tablet';
  return '/admin';
}
