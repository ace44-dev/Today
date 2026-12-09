import { createHmac, timingSafeEqual } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';

/** Telegram `initData` amal qilish muddati (soniya). Ilova ochilganda har safar yangisi beriladi. */
const MAX_AGE_SECONDS = 24 * 60 * 60;

type TelegramUser = { id?: number };

/**
 * Telegram Mini App `initData` imzosini tekshiradi va foydalanuvchi ID sini qaytaradi.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 * Imzo bo'lmasa yoki noto'g'ri bo'lsa, so'rov soxta hisoblanadi.
 */
export function verifyInitData(initData: string, botToken: string, now = Date.now()): string {
  if (!initData || initData.length > 4096) {
    throw new UnauthorizedException('Telegram sessiyasi topilmadi. WebApp’ni bot ichidan oching.');
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/i.test(hash)) {
    throw new UnauthorizedException('Telegram sessiya ma’lumotlari noto‘g‘ri.');
  }
  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(dataCheckString).digest();
  const received = Buffer.from(hash, 'hex');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new UnauthorizedException('Telegram sessiya ma’lumotlari noto‘g‘ri.');
  }

  const authDate = Number(params.get('auth_date'));
  if (!Number.isFinite(authDate) || now / 1000 - authDate > MAX_AGE_SECONDS) {
    throw new UnauthorizedException('Telegram sessiyasi eskirgan. Ilovani qayta oching.');
  }

  let user: TelegramUser;
  try {
    user = JSON.parse(params.get('user') ?? '') as TelegramUser;
  } catch {
    throw new UnauthorizedException('Telegram foydalanuvchisi aniqlanmadi.');
  }
  if (!Number.isSafeInteger(user.id) || Number(user.id) <= 0) {
    throw new UnauthorizedException('Telegram foydalanuvchisi aniqlanmadi.');
  }
  return String(user.id);
}
