import { createHash } from 'node:crypto';

/**
 * Ilgari `.env.example` ga tushib qolgan (ochiq) JWT kaliti. Faqat xeshi saqlanadi;
 * shu qiymat ishlatilsa, istalgan odam admin tokenini soxtalashtira oladi.
 */
const LEAKED_JWT_SECRET_SHA256 =
  '6d8e1b861da7983ea591d820cb85c8a94594a2b38054a13f4a2c84b91c8c4f12';

const MIN_JWT_SECRET_LENGTH = 32;

const HOWTO =
  "Yangisini yarating: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\" va server/.env dagi JWT_SECRET ga yozing.";

/**
 * Server ishga tushishidan oldin xavfsizlik sozlamalarini tekshiradi.
 * Xato bo'lsa, ilova ishga tushmaydi; production'da ochiq kalit ham rad etiladi.
 */
export function assertSecureConfig(
  env: NodeJS.ProcessEnv = process.env,
  warn: (message: string) => void = (message) => console.warn(message),
): void {
  const secret = env.JWT_SECRET ?? '';

  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET kamida ${MIN_JWT_SECRET_LENGTH} belgidan iborat bo'lishi kerak. ${HOWTO}`,
    );
  }

  const leaked =
    createHash('sha256').update(secret).digest('hex') === LEAKED_JWT_SECRET_SHA256;
  if (leaked) {
    const message =
      "JWT_SECRET ochiq repozitoriyda e'lon qilingan namunaviy qiymat. " + HOWTO;
    if (env.NODE_ENV === 'production') throw new Error(message);
    warn(`[XAVFSIZLIK] ${message}`);
  }

  if (env.NODE_ENV === 'production') {
    const missing = ['CORS_ORIGIN', 'DB_PASSWORD'].filter((name) => !env[name]);
    if (missing.length > 0) {
      throw new Error(
        `Production uchun majburiy sozlamalar berilmagan: ${missing.join(', ')}.`,
      );
    }
    if (!env.TRUST_PROXY) {
      warn(
        "[SOZLAMA] TRUST_PROXY berilmagan: reverse proxy (nginx) orqasida bo'lsa 1 qo'ying, aks holda login cheklovi barcha foydalanuvchilarni bitta IP deb hisoblaydi.",
      );
    }
    if (env.SWAGGER_ENABLED === 'true') {
      warn('[XAVFSIZLIK] Productionda Swagger (/api/docs) yoqilgan.');
    }
  }
}
