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
 * Bo'limga qo'shiladigan boshqa lavozimlar: takrorsiz, o'sish tartibida, bo'lim egasi bo'lgan lavozimni va
 * mavjud bo'lmagan lavozimni tashlab yuboradi.
 */
export function cleanIncludes(ids: number[] | undefined, selfId: number | null, existingIds: number[]): number[] {
  const known = new Set(existingIds);
  return [...new Set(ids ?? [])].filter((id) => id !== selfId && known.has(id)).sort((a, b) => a - b);
}
