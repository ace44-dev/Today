import { getAdminToken } from './auth';
import { readSharedCookie, removeSharedCookie, writeSharedCookie } from './sharedAuthCookie';

const TOKEN_KEY = 'today_qabul_token';
const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export function getQabulToken() {
  return sessionStorage.getItem(TOKEN_KEY) ?? readSharedCookie(TOKEN_KEY) ?? getAdminToken();
}

export function logoutQabul() {
  sessionStorage.removeItem(TOKEN_KEY);
  removeSharedCookie(TOKEN_KEY);
}

export async function loginQabul(username: string, password: string) {
  const response = await fetch(`${API_URL}/students/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.accessToken) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'Qabul login yoki paroli noto‘g‘ri.');
  }
  sessionStorage.setItem(TOKEN_KEY, payload.accessToken as string);
  writeSharedCookie(TOKEN_KEY, payload.accessToken as string);
}

export async function submitQabulRequest<T>(path: string, body: unknown): Promise<T> {
  const token = getQabulToken();
  if (!token) {
    window.location.assign('/login');
    throw new Error('Qayta tizimga kiring.');
  }

  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 || response.status === 403) {
    logoutQabul();
    window.location.assign('/login');
    throw new Error('Sessiya tugadi. Qayta tizimga kiring.');
  }
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'Ma’lumotni saqlab bo‘lmadi.');
  }
  return payload as T;
}
