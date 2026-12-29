import { BadRequestException } from '@nestjs/common';

/** Toshkent vaqti (UTC+5, yozgi vaqt yo'q). */
const TZ_OFFSET = '+05:00';
const pad = (n: number) => String(n).padStart(2, '0');

export type ExamMode = 'online' | 'offline';
export type WindowState = 'early' | 'open' | 'closed';

/** Sana (YYYY-MM-DD) va soatlar (HH:MM, Toshkent) dan imtihon oralig'i. Tugash boshlanishdan keyin va kelajakda bo'lishi shart. */
export function parseWindow(date: string, from: string, to: string, now = new Date()): { startsAt: Date; endsAt: Date } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Imtihon sanasi noto‘g‘ri.');
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!time.test(from) || !time.test(to)) throw new BadRequestException('Vaqt SS:DD körinişida bölsin, masalan 09:00.');
  // 2026-02-30 kabi sanalar ham rad etiladi (JS ularni keyingi oyga suradi).
  const noon = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(noon.getTime()) || noon.toISOString().slice(0, 10) !== date) throw new BadRequestException('Imtihon sanasi noto‘g‘ri.');
  const startsAt = new Date(`${date}T${from}:00${TZ_OFFSET}`);
  const endsAt = new Date(`${date}T${to}:00${TZ_OFFSET}`);
  if (endsAt <= startsAt) throw new BadRequestException('Tugaş vaqti boşlaniş vaqtidan keyin bölsin.');
  if (endsAt <= now) throw new BadRequestException('Bu vaqt allaqaçon ötib ketgan.');
  return { startsAt, endsAt };
}

/** Imtihonni hozir boshlash mumkinmi: vaqti belgilanmagan imtihon doim ochiq. */
/**
 * Imtihon tugash payti. Oraliq — boshlash vaqti: xodim shu oraliqda istalgan paytda boshlaydi va varaqdagi to'liq vaqtni oladi
 * (hamma bir vaqtda boshlay olmaydi). Varaqda vaqt yo'q bo'lsa, oraliq tugashi chegara. Ikkalasi ham bo'lmasa, chegara yo'q.
 */
export function attemptDeadline(now: Date, durationMin: number | null, windowEnd: Date | null): Date | null {
  if (durationMin && durationMin > 0) return new Date(now.getTime() + durationMin * 60_000);
  return windowEnd;
}

export function windowState(now: Date, startsAt: Date | null, endsAt: Date | null): WindowState {
  if (startsAt && now < startsAt) return 'early';
  if (endsAt && now > endsAt) return 'closed';
  return 'open';
}

export function placeLabel(mode: ExamMode, filialName: string | null, room: string | null): string {
  if (mode === 'online') return 'Online';
  // Faqat raqam yozilsa "-xona" qo'shiladi: "12" → "12-xona", "Katta zal" o'zgarmaydi.
  const place = room ? (/^\d+$/.test(room) ? `${room}-xona` : room) : '';
  return `Offline: ${filialName ? `${filialName} filiali` : 'markazda'}${place ? `, ${place}` : ''}`;
}

/** Toshkent vaqtida "28.12, 09:00–10:30". */
export function windowLabel(startsAt: Date, endsAt: Date): string {
  const local = (d: Date) => new Date(d.getTime() + 5 * 3600_000);
  const s = local(startsAt); const e = local(endsAt);
  const day = `${pad(s.getUTCDate())}.${pad(s.getUTCMonth() + 1)}`;
  return `${day}, ${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())}–${pad(e.getUTCHours())}:${pad(e.getUTCMinutes())}`;
}

/** Xodimga Telegram xabari: fan, vaqt, joy va kirmasa jarima haqida ogohlantirish. */
export function examNoticeText(subject: string, startsAt: Date, endsAt: Date, place: string): string {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `📝 <b>Sizga imtihon belgilandi</b>\nFan: <b>${esc(subject)}</b>\nBoşlaş mumkin: <b>${windowLabel(startsAt, endsAt)}</b>\nJoyi: <b>${esc(place)}</b>\n\n`
    + 'Shu oraliqda istalgan paytda HR botida «Boşlaş» ni bosing: varaq vaqti boşlagan paytingizdan sanaladi. Boşlamasangiz, past natija kabi jarima yoziladi.';
}

/** Reyting: o'rtacha foiz bo'yicha (tenglikda ko'p imtihon topshirgan oldinda), teng o'rtachaga bir xil o'rin. Imtihonsizlar kirmaydi. */
export function rankEmployees(rows: Array<{ employeeId: number; percents: number[] }>) {
  const scored = rows.filter((row) => row.percents.length > 0).map((row) => ({
    employeeId: row.employeeId,
    average: Math.round(row.percents.reduce((sum, p) => sum + p, 0) / row.percents.length),
    exams: row.percents.length,
  }));
  scored.sort((a, b) => b.average - a.average || b.exams - a.exams || a.employeeId - b.employeeId);
  return scored.map((row, index) => ({ ...row, rank: index > 0 && scored[index - 1].average === row.average ? 0 : index + 1 }))
    .map((row, index, all) => ({ ...row, rank: row.rank || all.slice(0, index).reverse().find((r) => r.rank)!.rank }));
}
