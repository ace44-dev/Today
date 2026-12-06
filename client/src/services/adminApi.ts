
import { getAdminToken, logoutAdmin } from './auth';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export async function adminApi<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getAdminToken();

  if (!token) {
    logoutAdmin();
    window.location.assign('/login');
    throw new Error('Admin avtorizatsiyasi talab qilinadi.');
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
      // FormData (fayl yuklash) uchun brauzer o'zi boundary bilan Content-Type qo'yadi.
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    },
  });

  if (response.status === 401) {
    logoutAdmin();
    window.location.assign('/login');
    throw new Error('Sessiya tugagan. Qayta tizimga kiring.');
  }

  if (response.status === 403) {
    throw new Error('Bu amal uchun huquqingiz yetarli emas.');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(
      (Array.isArray(data.message) ? data.message.join(' ') : data.message) ||
        'API so‘rovida xatolik.',
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/** Server `?page=` bilan qaytaradigan sahifalangan ro'yxat. */
export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export type QueryValue = string | number | boolean | undefined | null;

/** `{a: 1, b: ""}` -> `?a=1` (bo'sh qiymatlar tushiriladi). */
export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}
