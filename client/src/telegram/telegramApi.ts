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

