/** Telegram xabarlari matni (HTML). Foydalanuvchi matni har doim escape qilinadi. */

export const esc = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const LEAVE_KIND: Record<string, string> = { vacation: 'Yillik ta‘til', sick: 'Kasallik', day_off: 'Dam olış küni', unpaid: 'Haqsiz ta‘til' };
export const leaveKindLabel = (kind: string) => LEAVE_KIND[kind] ?? kind;

const shortDate = (iso: string) => { const [, m, d] = iso.slice(0, 10).split('-'); return `${d}.${m}`; };
const range = (from: string, to: string) => (from.slice(0, 10) === to.slice(0, 10) ? shortDate(from) : `${shortDate(from)}–${shortDate(to)}`);
const dayCount = (from: string, to: string) => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000) + 1;
const line = (...parts: Array<string | null | undefined | false>) => parts.filter(Boolean).join(' · ');

export const applicationText = (a: { fullName: string; filialName: string; departmentName?: string | null; phone: string }) =>
  `<b>Yangi ariza</b>\n${esc(a.fullName)}\n${esc(line(a.filialName, a.departmentName, a.phone))}\nHR panelidagi «Arizalar» bölimida köring.`;

export const leaveRequestText = (l: { fullName: string; positionName?: string | null; kind: string; dateFrom: string; dateTo: string; reason?: string | null }) =>
  `<b>Ta‘til so‘rovi</b>\n${esc(line(l.fullName, l.positionName))}\n${esc(line(leaveKindLabel(l.kind), range(l.dateFrom, l.dateTo), `${dayCount(l.dateFrom, l.dateTo)} kun`))}${l.reason ? `\nSabab: ${esc(l.reason)}` : ''}`;

export const leaveDecisionText = (l: { kind: string; dateFrom: string; dateTo: string; decision: 'approved' | 'rejected'; note?: string | null }) =>
  `<b>Ta‘til so‘rovingiz ${l.decision === 'approved' ? 'tasdiqlandi' : 'rad etildi'}</b>\n${esc(line(leaveKindLabel(l.kind), range(l.dateFrom, l.dateTo)))}${l.note ? `\nIzoh: ${esc(l.note)}` : ''}`;

const FLAG_TEXT: Record<string, string> = { outside_geofence: 'Joylaşuv filialdan tashqarida', geo_weak: 'Joylaşuv aniq emas (taxminiy)', no_geo: 'Joylaşuv yuborilmagan', no_photo: 'Selfi yöq' };
/** Menejerga ko'rsatiladigan shubhali belgilar; bo'sh bo'lsa xabar yuborilmaydi. */
export const suspiciousReasons = (flags: string[]) => Object.keys(FLAG_TEXT).filter((f) => flags.includes(f)).map((f) => FLAG_TEXT[f]);

export const suspiciousText = (s: { fullName: string; filialName?: string | null; time: string; reasons: string[]; distanceM?: number | null }) =>
  `<b>Shubhali davomat</b>\n${esc(line(s.fullName, s.filialName))}\n${esc(line(`Kiriş ${s.time}`, ...s.reasons, s.distanceM ? `${s.distanceM} m` : null))}\nHR panelidagi «Davomat» bölimida tekşiring.`;

export const examResultText = (title: string, score: number, max: number, level?: { level: string; scale: string } | null) =>
  `<b>Imtihon natijasi</b>\n${esc(title)}\n${score} / ${max} ball${level ? `\nDaraja: <b>${esc(level.level)}</b> (${esc(level.scale)})` : ''}`;

export const examAssignedText = (paperTitle: string) =>
  `<b>Sizga imtihon tayinlandi</b>\n${esc(paperTitle)}\nTelegram ilovasining bosh sahifasidan topşiring.`;
