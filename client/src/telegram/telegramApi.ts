import { storeLoginSession, type AdminUser } from '../services/auth';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export type TelegramTeacherProfile = AdminUser & {
  phone: string;
  schoolName: string;
  filialName: string;
};

type TelegramLoginResponse = {
  linked: boolean;
  message?: string;
  accessToken?: string;
  tokenType?: string;
  user?: TelegramTeacherProfile;
};

export async function telegramTeacherLogin(initData: string): Promise<TelegramLoginResponse> {
  const response = await fetch(`${API_URL}/telegram/teacher/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ initData }),
  });
  const payload = await response.json().catch(() => ({})) as TelegramLoginResponse & { message?: string | string[] };
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'Telegram orqali kirib bo‘lmadi.');
  }
  if (payload.linked && payload.accessToken && payload.user) {
    storeLoginSession(payload.accessToken, payload.user);
  }
  return payload;
}


const SIGNED_OUT_KEY = 'today_tg_signed_out';

/**
 * Foydalanuvchi o'zi chiqib ketgan (yoki o'quvchi sifatida kirgan) bo'lsa, bot orqali avtomatik kirish
 * qayta yoqilmasin. Mini-app yopilib ochilganda ham saqlanishi uchun `localStorage` ishlatiladi
 * (sessionStorage yopilganda tozalanib, o'qituvchi paneli qayta ochilib ketardi).
 */
export function markSignedOut(): void {
  try { localStorage.setItem(SIGNED_OUT_KEY, '1'); } catch { /* xotira yopiq */ }
}
export function clearSignedOut(): void {
  try { localStorage.removeItem(SIGNED_OUT_KEY); sessionStorage.removeItem(SIGNED_OUT_KEY); } catch { /* xotira yopiq */ }
}
export function wasSignedOut(): boolean {
  try { return localStorage.getItem(SIGNED_OUT_KEY) === '1' || sessionStorage.getItem(SIGNED_OUT_KEY) === '1'; } catch { return false; }
}
