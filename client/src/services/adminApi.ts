
import { getAdminToken, logoutAdmin, redirectToLogin } from './auth';
import { getActiveFilial } from './filialStore';
import { ownerScopeHeader } from './ownerScopeStore';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

/** Server xatosi: HTTP holati va javobdagi qo'shimcha maydonlar (masalan `retryAfterSec`) bilan. */
export class ApiError extends Error {
  readonly status: number;
  readonly data: Record<string, unknown>;

  constructor(message: string, status: number, data: Record<string, unknown>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/** Boshqa ilova ichida (masalan HR Mini App) shu sessiya o'rniga beriladigan token. Saqlanmaydi, faqat xotirada. */
let tokenOverride: string | null = null;
export function setApiTokenOverride(token: string | null) { tokenOverride = token; }

/**
 * Bir vaqtda ketayotgan bir xil GET so'rovlarni bittaga birlashtiradi (sahifa ochilganda bir nechta komponent
 * bir xil endpointni so'raydi). Javob kelishi bilan yozuv o'chadi, shuning uchun eskirgan ma'lumot qolmaydi.
 * Har bir chaqiruvchi o'z nusxasini oladi (biri obyektni o'zgartirsa, boshqasiga tegmaydi).
 */
const inflightGets = new Map<string, Promise<unknown>>();

export function adminApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const isPlainGet = (options.method ?? 'GET').toUpperCase() === 'GET' && !options.body && !options.signal;
  if (!isPlainGet) return adminRequest<T>(endpoint, options);

  const key = [tokenOverride ?? getAdminToken() ?? '', getActiveFilial() ?? '', JSON.stringify(ownerScopeHeader()), endpoint].join('|');
  const pending = inflightGets.get(key) as Promise<T> | undefined;
  if (pending) return pending.then((data) => structuredClone(data));

  const request = adminRequest<T>(endpoint, options);
  inflightGets.set(key, request);
  const release = () => { if (inflightGets.get(key) === request) inflightGets.delete(key); };
  request.then(release, release);
  return request;
}

async function adminRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = tokenOverride ?? getAdminToken();

  if (!token) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Admin avtorizatsiyasi talab qilinadi.');
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
      ...(getActiveFilial() ? { 'X-Filial': getActiveFilial() as string } : {}),
      ...ownerScopeHeader(),
      // FormData (fayl yuklash) uchun brauzer o'zi boundary bilan Content-Type qo'yadi.
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    },
  });

  if (response.status === 401) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Sessiya tugagan. Qayta tizimga kiring.');
  }

  if (response.status === 403) {
    throw new Error('Bu amal uçun huquqingiz yetarli emas.');
  }

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(
      (Array.isArray(data.message) ? data.message.join(' ') : data.message) ||
        'API sörovida xatolik.',
      response.status,
      data,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/** Himoyalangan faylni (masalan, o'quvchi ovoz yozuvi) token bilan yuklab, Blob qaytaradi: `<audio src>` sarlavha yubora olmaydi. */
export async function adminBlob(endpoint: string): Promise<Blob> {
  const token = getAdminToken();
  if (!token) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Admin avtorizatsiyasi talab qilinadi.');
  }
  const response = await fetch(`${API_URL}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}`, ...(getActiveFilial() ? { 'X-Filial': getActiveFilial() as string } : {}), ...ownerScopeHeader() },
  });
  if (response.status === 401) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Sessiya tugagan. Qayta tizimga kiring.');
  }
  if (response.status === 403) throw new Error('Bu amal uçun huquqingiz yetarli emas.');
  if (!response.ok) throw new Error(response.status === 404 ? 'Yozuv topilmadi.' : 'Yozuvni yuklab bölmadi.');
  return response.blob();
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
