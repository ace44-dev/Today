import type { FilialScope } from '../filials/filial-scope.js';
import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { FinanceService } from '../finance/finance.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { buildDebtMessage, normalizePhone } from './notification-message.js';
import { createSmsProvider, type SmsProvider } from './sms-provider.js';

/** Bir o'quvchiga qarz eslatmasi shu kunlar ichida qayta yuborilmaydi. */
export const REMINDER_COOLDOWN_DAYS = 3;
const MAX_PER_REQUEST = 200;

export type NotificationStatus = 'sent' | 'logged' | 'failed' | 'skipped';

export interface ReminderResult {
  studentId: string;
  fullName: string;
  status: NotificationStatus;
  reason: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private provider: SmsProvider | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly financeService: FinanceService,
    private readonly settingsService: SettingsService,
  ) {}

  private getProvider(): SmsProvider {
    this.provider ??= createSmsProvider();
    return this.provider;
  }

  /** Qarzdor o'quvchilarning ota-onasiga SMS eslatma. `studentIds` berilmasa — barcha qarzdorlarga. */
  async sendDebtReminders(studentIds: string[] | undefined, userId: number, scope: FilialScope) {
    const provider = this.getProvider();
    const { centerName } = await this.settingsService.get();
    const report = await this.financeService.debts(undefined, {}, scope);
    const wanted = studentIds ? new Set(studentIds) : null;
    const targets = report.items
      .filter((item) => !wanted || wanted.has(item.studentId))
      .slice(0, MAX_PER_REQUEST);

    const results: ReminderResult[] = [];
    for (const item of targets) {
      const phone = normalizePhone(item.parentPhone) ?? normalizePhone(item.phone);
      const message = buildDebtMessage({
        centerName,
        studentName: item.fullName,
        groups: item.groups,
        debt: item.debt,
      });

      let status: NotificationStatus;
      let reason = '';
      if (!phone) {
        status = 'skipped';
        reason = 'Yaroqli telefon raqami yöq.';
      } else if (await this.recentlyReminded(item.studentId)) {
        status = 'skipped';
        reason = `Oxirgi ${REMINDER_COOLDOWN_DAYS} kunda eslatma yuborilgan.`;
      } else {
        try {
          await provider.send(phone, message);
          status = provider.delivers ? 'sent' : 'logged';
        } catch (error) {
          status = 'failed';
          reason = error instanceof Error ? error.message : 'Noma’lum xato';
          this.logger.warn(`SMS yuborilmadi (${item.studentId}): ${reason}`);
        }
      }

      await this.dataSource.query(
        `INSERT INTO notifications (student_id, kind, phone, message, provider, status, error, created_by)
         VALUES ($1, 'debt_reminder', $2, $3, $4, $5, $6, $7)`,
        [item.studentId, phone ?? '', message, provider.name, status, reason, userId],
      );
      results.push({ studentId: item.studentId, fullName: item.fullName, status, reason });
    }

    const count = (status: NotificationStatus) => results.filter((r) => r.status === status).length;
    return {
      provider: provider.name,
      delivers: provider.delivers,
      summary: {
        sent: count('sent'),
        logged: count('logged'),
        failed: count('failed'),
        skipped: count('skipped'),
      },
      results,
    };
  }

  private async recentlyReminded(studentId: string): Promise<boolean> {
    const rows = await this.dataSource.query(
      `SELECT 1 FROM notifications
       WHERE student_id = $1 AND kind = 'debt_reminder' AND status IN ('sent', 'logged')
         AND created_at > now() - make_interval(days => $2::int)
       LIMIT 1`,
      [studentId, REMINDER_COOLDOWN_DAYS],
    );
    return rows.length > 0;
  }

  list(limit: number, scope: FilialScope) {
    return this.dataSource.query(
      `SELECT n.id, n.student_id AS "studentId", s.full_name AS "studentName", n.kind,
              n.phone, n.message, n.provider, n.status, n.error,
              n.created_at AS "createdAt", u.full_name AS "createdByName"
       FROM notifications n
       JOIN student_intakes s ON s.id = n.student_id
       LEFT JOIN users u ON u.id = n.created_by
       WHERE s.filial_id = ANY($2::int[])
       ORDER BY n.created_at DESC, n.id DESC LIMIT $1`,
      [Math.min(Math.max(Math.floor(limit) || 100, 1), 500), scope.ids],
    );
  }
}
