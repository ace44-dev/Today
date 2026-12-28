/** Yo'riqnoma: video havolasini tekshirish va xodimga ko'rinishini aniqlash (DB'siz, test qilinadi). */

export const GUIDE_AUDIENCES = ['all', 'probation', 'active'] as const;
export type GuideAudience = (typeof GUIDE_AUDIENCES)[number];

/** YouTube havolasidan video identifikatori (watch, youtu.be, shorts, embed, live); topilmasa null. */
export function youtubeId(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\.|^m\./, '').toLowerCase();
  let id: string | null = null;
  if (host === 'youtu.be') id = parsed.pathname.slice(1).split('/')[0] || null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') id = parsed.searchParams.get('v');
    else {
      const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = match ? match[1] : null;
    }
  }
  return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
}

/**
 * Video manzili qabul qilinadimi: o'zimiz yuklagan fayl (`/uploads/...`) yoki https havola (YouTube va boshqa).
 * Boshqa sxemalar (javascript:, http:) rad etiladi.
 */
export function isAllowedVideoUrl(url: string): boolean {
  const value = url.trim();
  if (/^\/uploads\/[A-Za-z0-9._-]+$/.test(value)) return true;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Xodim holatiga qarab yo'riqnoma ko'rinadimi: "probation" faqat sinovdagilarga, "active" ishdagilarga (ta'tildagilar ham). */
export function audienceMatches(audience: GuideAudience, employeeStatus: string): boolean {
  if (employeeStatus === 'dismissed') return false;
  if (audience === 'all') return true;
  if (audience === 'probation') return employeeStatus === 'probation';
  return employeeStatus === 'active' || employeeStatus === 'leave';
}

/**
 * Lavozimga yo'riqnoma bo'limlarini belgilash: tanlangan bo'limlarga lavozim qo'shiladi, qolganlaridan olib tashlanadi.
 * Faqat o'zgargan bo'limlar qaytadi; boshqa lavozimlar tegilmaydi.
 */
export function positionGuidesPatch(guides: Array<{ id: number; positionIds: number[] }>, positionId: number, guideIds: number[]): Array<{ id: number; positionIds: number[] }> {
  const wanted = new Set(guideIds);
  const out: Array<{ id: number; positionIds: number[] }> = [];
  for (const guide of guides) {
    const has = guide.positionIds.includes(positionId);
    if (wanted.has(guide.id) && !has) out.push({ id: guide.id, positionIds: [...guide.positionIds, positionId] });
    else if (!wanted.has(guide.id) && has) out.push({ id: guide.id, positionIds: guide.positionIds.filter((id) => id !== positionId) });
  }
  return out;
}
