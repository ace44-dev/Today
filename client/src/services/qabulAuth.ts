import { getAdminToken, getAdminUser, logoutAdmin } from './auth';
import { readSharedCookie, removeSharedCookie, writeSharedCookie } from './sharedAuthCookie';

const TOKEN_KEY = 'today_qabul_token';
const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export function getQabulToken() {
  const qabulToken = sessionStorage.getItem(TOKEN_KEY) ?? readSharedCookie(TOKEN_KEY);
  if (qabulToken) return qabulToken;
  return getAdminUser()?.role === 'admin' ? getAdminToken() : null;
}

export function logoutQabul() {
  sessionStorage.removeItem(TOKEN_KEY);
  removeSharedCookie(TOKEN_KEY);
}

export async function loginQabul(username: string, password: string) {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/students/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error('Serverga ulanib bo\u2019lmadi. Backend ishga tushganini tekshiring.');
  }
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || (response.status >= 500
      ? 'Qabul serverida xatolik. Backend va sozlamalarni tekshiring.'
      : 'Qabul login yoki parol xato.'));
  }
  if (!payload.accessToken) throw new Error('Qabul serveridan kirish tokeni kelmadi. Backend javobini tekshiring.');
  logoutAdmin();
  sessionStorage.setItem(TOKEN_KEY, payload.accessToken as string);
  writeSharedCookie(TOKEN_KEY, payload.accessToken as string);
}

export async function qabulRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getQabulToken();
  if (!token) {
    window.location.assign('/login');
    throw new Error('Qayta tizimga kiring.');
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    logoutQabul();
    window.location.assign('/login');
    throw new Error('Sessiya tugadi. Qayta tizimga kiring.');
  }
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'So\u2018rovni bajarib bo\u2018lmadi.');
  }
  return payload as T;
}

export function submitQabulRequest<T>(path: string, body: unknown): Promise<T> {
  return qabulRequest<T>(path, { method: 'POST', body: JSON.stringify(body) });
}
