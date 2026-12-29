import { BadRequestException, Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { createSmsProvider, type SmsProvider } from '../notifications/sms-provider.js';
import { DEFAULT_BIRTHDAY_TEMPLATE, birthdayAnnouncement, birthdayToday, plainText, renderGreeting, turnsOn } from './hr-birthday-logic.js';
import { HrNotifyService } from './hr-notify.service.js';

export interface BirthdaySettings { enabled: boolean; template: string; sendHour: number; notifyHr: boolean }

const tashkent = () => {
  const now = new Date();
  return {
    date: now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' }),
    hour: Number(now.toLocaleString('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', hour12: false })),
  };
};

/**
 * Tug'ilgan kun tabrigi: har kuni belgilangan soatdan keyin o'sha kuni tug'ilgan xodimlarga HR bot (Telegram), tizim bildirishnomasi
 * va (SMS provayder ulangan bo'lsa) SMS yuboriladi. Har xodimga yiliga bir marta (`hr_birthday_log`).
 */
@Injectable()
export class HrBirthdayService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(HrBirthdayService.name);
  private timer: NodeJS.Timeout | null = null;
  private sms: SmsProvider | null = null;

  constructor(private readonly dataSource: DataSource, private readonly notify: HrNotifyService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.run().catch((error) => this.logger.warn(`Tabrik: ${error instanceof Error ? error.message : error}`)), 10 * 60_000);
    setTimeout(() => void this.run().catch(() => undefined), 30_000).unref?.();
  }

  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async getSettings(): Promise<BirthdaySettings> {
    const [row] = await this.dataSource.query(
      `SELECT enabled, template, send_hour AS "sendHour", notify_hr AS "notifyHr" FROM hr_birthday_settings WHERE id = 1`);
    return row ?? { enabled: true, template: DEFAULT_BIRTHDAY_TEMPLATE, sendHour: 9, notifyHr: true };
  }

  async saveSettings(dto: Partial<BirthdaySettings>) {
    // DTO yuborilmagan maydonlarni undefined qilib beradi: ular saqlangan qiymatni o'chirmasin.
    const given = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) as Partial<BirthdaySettings>;
    const next = { ...(await this.getSettings()), ...given };
    next.template = (next.template ?? '').trim();
    if (next.template.length < 10) throw new BadRequestException('Tabrik matni juda qisqa.');
    if (!next.template.includes('{ism}')) throw new BadRequestException('Matnda {ism} bölişi kerak: u xodim ismi bilan almaşadi.');
    await this.dataSource.query(
      `INSERT INTO hr_birthday_settings (id, enabled, template, send_hour, notify_hr, updated_at) VALUES (1, $1, $2, $3, $4, now())
       ON CONFLICT (id) DO UPDATE SET enabled = $1, template = $2, send_hour = $3, notify_hr = $4, updated_at = now()`,
      [next.enabled, next.template, next.sendHour, next.notifyHr]);
    return next;
  }

  /** Shu yil tabriklanganlar (HR sahifasida ko'rsatish uchun). */
  async sentThisYear() {
    return this.dataSource.query(
      `SELECT l.employee_id AS "employeeId", trim(concat_ws(' ', e.first_name, e.last_name)) AS "fullName", l.sent_at AS "sentAt", l.channels
         FROM hr_birthday_log l JOIN employees e ON e.id = l.employee_id
        WHERE l.year = $1 ORDER BY l.sent_at DESC LIMIT 200`, [Number(tashkent().date.slice(0, 4))]);
  }

  /** Bugun tabriklanishi kerak bo'lganlarga yuboradi. O'chirilgan bo'lsa hech narsa qilmaydi; `force` — soatni kutmaydi. */
  async run(force = false) {
    const settings = await this.getSettings();
    const now = tashkent();
    if (!settings.enabled || (!force && now.hour < settings.sendHour)) return { sent: 0 };
    const year = Number(now.date.slice(0, 4));
    const rows: { id: number; name: string; birth: string; phone: string | null; userId: number | null; filialId: number | null; position: string | null }[] = await this.dataSource.query(
      `SELECT e.id, trim(concat_ws(' ', e.first_name, e.last_name)) AS name, e.birth_date::text AS birth, e.phone, e.user_id AS "userId", e.filial_id AS "filialId",
              p.name AS position
         FROM employees e LEFT JOIN hr_positions p ON p.id = e.position_id
        WHERE e.birth_date IS NOT NULL AND e.status IN ('active', 'probation', 'leave')
          AND extract(month FROM e.birth_date) = extract(month FROM $1::date)
          AND NOT EXISTS (SELECT 1 FROM hr_birthday_log l WHERE l.employee_id = e.id AND l.year = $2)`,
      [now.date, year]);
    let sent = 0;
    for (const row of rows.filter((r) => birthdayToday(r.birth, now.date))) {
      // Avval jurnalga yoziladi: ikki marta yuborilmaydi (server qayta ishga tushsa ham).
      const claimed = await this.dataSource.query(
        `INSERT INTO hr_birthday_log (employee_id, year) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING employee_id`, [row.id, year]);
      if (!returnedRows(claimed).length) continue;
      const text = renderGreeting(settings.template, { name: row.name, turns: turnsOn(row.birth, now.date) });
      const channels: string[] = [];
      await this.notify.toEmployees([row.id], text);
      channels.push('telegram');
      if (row.userId) {
        await this.dataSource.query(`INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'birthday', $2, $3)`,
          [row.userId, 'Tug‘ilgan kuningiz bilan! 🎉', plainText(text)]);
        channels.push('app');
      }
      this.sms ??= createSmsProvider();
      if (this.sms.delivers && row.phone) {
        try { await this.sms.send(row.phone.replace(/\D/g, ''), plainText(text)); channels.push('sms'); }
        catch (error) { this.logger.warn(`Tabrik SMS ${row.id}: ${error instanceof Error ? error.message : error}`); }
      }
      // E'lonlar: filial xodimlari (filialsiz xodim bo'lsa hamma) ko'radi. Bildirishnoma yuborilmaydi, e'lon ro'yxatida chiqadi.
      const post = birthdayAnnouncement(row.name, row.position);
      await this.dataSource.query(
        `INSERT INTO announcements (title, body, audience, roles, filial_id, created_by) VALUES ($1, $2, 'staff', NULL, $3, NULL)`,
        [post.title, post.body, row.filialId]);
      channels.push('elon');
      await this.dataSource.query(`UPDATE hr_birthday_log SET channels = $3 WHERE employee_id = $1 AND year = $2`, [row.id, year, channels]);
      if (settings.notifyHr) await this.notify.toStaff(`🎂 Bugun <b>${renderGreeting('{ism}', { name: row.name, turns: 0 })}</b>ning tug‘ilgan kuni. Tabrik yuborildi.`, { filialId: row.filialId, managers: true });
      sent += 1;
    }
    return { sent };
  }
}
