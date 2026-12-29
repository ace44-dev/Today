import type { GeoCheck } from './hr-attendance-logic.js';

/** Yo'riqnoma imtihoni rejasi: qaysi darsdan nechta savol. */
export type GuidePlanItem = { lessonId: number; count: number };

/**
 * HR kiritgan rejani tekshiradi: bir dars ikki marta kelsa qo'shiladi, 0 lar tashlanadi,
 * darsdagi savoldan ko'p so'ralsa xato. `available` — dars → undagi savollar soni.
 */
export function cleanGuidePlan(raw: readonly GuidePlanItem[], available: ReadonlyMap<number, number>): { plan: GuidePlanItem[]; error: string | null } {
  const merged = new Map<number, number>();
  for (const item of raw) {
    const count = Math.floor(Number(item.count));
    if (!Number.isFinite(count) || count <= 0) continue;
    merged.set(item.lessonId, (merged.get(item.lessonId) ?? 0) + count);
  }
  const plan = [...merged].map(([lessonId, count]) => ({ lessonId, count }));
  if (!plan.length) return { plan, error: 'Kamida bitta mavzu tanlang va savol sonini yozing.' };
  for (const item of plan) {
    const have = available.get(item.lessonId);
    if (have === undefined) return { plan, error: 'Tanlangan mavzu topilmadi yoki unda savol yöq.' };
    if (item.count > have) return { plan, error: `Mavzuda ${have} ta savol bor, ${item.count} ta söralgan.` };
  }
  return { plan, error: null };
}

/** Imtihon nomi: bitta mavzu bo'lsa o'zi, ko'p bo'lsa birinchisi va soni. */
export function guideExamTitle(lessonTitles: readonly string[]): string {
  if (lessonTitles.length === 0) return 'Yöriqnoma imtihoni';
  if (lessonTitles.length === 1) return `Yöriqnoma: ${lessonTitles[0]}`;
  return `Yöriqnoma: ${lessonTitles[0]} va yana ${lessonTitles.length - 1} mavzu`;
}

/**
 * Markazdagi (offline) imtihon faqat filial ichida boshlanadi. Filial nuqtasi kiritilmagan bo'lsa tekshirib bo'lmaydi:
 * ruxsat beriladi (HR qurilmasida ham shunday). Xato matni yoki null.
 */
export function offlineGeoError(check: GeoCheck, filialHasPoint: boolean): string | null {
  if (!filialHasPoint || check.flag === null) return null;
  if (check.flag === 'outside_geofence') return 'Bu imtihon markazda topşiriladi. Siz filial hududidan taşqaridasiz.';
  if (check.flag === 'geo_weak') return 'Joylaşuv aniq emas: telefonda GPS ni yoqing va bir oz kutib qayta urining.';
  return "Joylaşuv olinmadi: telefonda joylaşuvni yoqing va Telegram'ga ruxsat bering.";
}

/** Xodimga Telegram xabari. */
export function guideExamNoticeText(title: string, when: string, durationMin: number, place: string, passPercent: number): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `📝 <b>Sizga imtihon belgilandi</b>\n${esc(title)}\nBoşlaş mumkin: <b>${esc(when)}</b>\nVaqti: <b>${durationMin} daqiqa</b> (boşlagan paytingizdan)\nJoyi: <b>${esc(place)}</b>\nÖtiş uçun: <b>${passPercent} %</b>\n\n`
    + 'Shu oraliqda istalgan paytda HR botining bosh sahifasida «Boşlaş» ni bosing. Boşlamasangiz yoki ötolmasangiz, jarima yoziladi.';
}
