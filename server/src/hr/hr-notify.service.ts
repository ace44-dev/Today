import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

/**
 * HR Telegram xabarlari (@TodayHRbot). Xabar yuborilmasa asosiy amal buzilmaydi: xato faqat logga yoziladi.
 * Xodim faqat telefon raqami orqali botga ulangan bölsa (employees.telegram_user_id) xabar oladi.
 */
@Injectable()
export class HrNotifyService {
  private readonly logger = new Logger(HrNotifyService.name);

  constructor(private readonly dataSource: DataSource, private readonly config: ConfigService) {}

  /** HR va superadmin (hamma filial), ixtiyoriy ravishda shu filial menejerlari. Tizim hisobi va Telegram ulangan xodimlar. */
  async toStaff(text: string, opts: { filialId?: number | null; managers?: boolean } = {}) {
    if (!this.token()) return;
    try {
      const rows = (await this.dataSource.query(
        `SELECT DISTINCT e.telegram_user_id AS id
           FROM employees e JOIN users u ON u.id = e.user_id
          WHERE e.telegram_user_id IS NOT NULL AND e.status <> 'dismissed' AND u.is_active
            AND (u.role IN ('hr', 'superadmin') OR ($2::boolean AND u.role = 'manager' AND u.filial_id = $1))`,
        [opts.filialId ?? null, !!opts.managers && opts.filialId != null],
      )) as { id: string | number }[];
      await this.sendAll(rows.map((r) => Number(r.id)), text);
    } catch (error) {
      this.logger.warn(`HR xabari yuborilmadi: ${this.message(error)}`);
    }
  }

  async toEmployees(employeeIds: number[], text: string) {
    if (!this.token() || !employeeIds.length) return;
    try {
      const rows = (await this.dataSource.query(
        `SELECT telegram_user_id AS id FROM employees WHERE id = ANY($1::int[]) AND telegram_user_id IS NOT NULL AND status <> 'dismissed'`, [employeeIds],
      )) as { id: string | number }[];
      await this.sendAll(rows.map((r) => Number(r.id)), text);
    } catch (error) {
      this.logger.warn(`Xodimga xabar yuborilmadi: ${this.message(error)}`);
    }
  }

  private async sendAll(chatIds: number[], text: string) {
    for (const chatId of new Set(chatIds.filter((id) => Number.isFinite(id) && id > 0))) {
      try {
        await this.call('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true });
      } catch (error) {
        this.logger.warn(`Telegram xabari ${chatId} ga bormadi: ${this.message(error)}`);
      }
    }
  }

  private token() { return this.config.get<string>('TELEGRAM_HR_BOT_TOKEN')?.trim(); }
  private message(error: unknown) { return error instanceof Error ? error.message : String(error); }

  private async call(method: string, payload: Record<string, unknown>) {
    const response = await fetch(`https://api.telegram.org/bot${this.token()}/${method}`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(10_000),
    });
    const result = (await response.json()) as { ok: boolean; description?: string };
    if (!response.ok || !result.ok) throw new Error(result.description || `Telegram ${method} bajarilmadi`);
  }
}
