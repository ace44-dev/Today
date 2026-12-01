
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
      'Content-Type': 'application/json',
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
