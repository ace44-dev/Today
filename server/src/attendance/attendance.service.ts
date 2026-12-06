import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { DataSource } from 'typeorm';
import { normalizePhone } from '../notifications/notification-message.js';
import { createSmsProvider, type SmsProvider } from '../notifications/sms-provider.js';
import { likeTerm, toPaged, type PageParams } from '../common/pagination.js';
import { SettingsService } from '../settings/settings.service.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class AbsenceNoticesDto {
  @Matches(DATE)
  date: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @Type(() => Number)
  @IsInt({ each: true })
  studentIds: number[];
}

export function buildAbsenceMessage(input: { centerName: string; studentName: string; date: string }): string {
  return `Hurmatli ota-ona! ${input.studentName} ${input.date} kuni darsga kelmadi. ${input.centerName}`;
}

@Injectable()
export class AttendanceService {
  private readonly logger = new Logger(AttendanceService.name);
  private provider: SmsProvider | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsService: SettingsService,
  ) {}

  private getProvider(): SmsProvider {
    this.provider ??= createSmsProvider();
    return this.provider;
  }

  groups() {
    return this.dataSource.query(`SELECT id, name FROM school_groups ORDER BY name`);
  }

  /** O'quvchilar kesimida davomat: davr ichida jurnalga yozilgan darslar bo'yicha. */
  async report(filters: { from: string; to: string; groupId?: number; q?: string; paging: PageParams | null }) {
    const params: unknown[] = [filters.from, filters.to];
    const where = ['s.is_active = true'];
    if (filters.groupId) {
      params.push(filters.groupId);
      where.push(`s.group_id = $${params.length}`);
    }
    const term = likeTerm(filters.q);
    if (term) {
      params.push(term);
      where.push(`lower(s.full_name) LIKE $${params.length}`);
    }
    const base = `
      FROM school_students s
      JOIN school_groups g ON g.id = s.group_id
      LEFT JOIN (
        SELECT e.student_id,
          count(*)::int AS lessons,
          count(*) FILTER (WHERE e.attendance = 'present')::int AS present,
          count(*) FILTER (WHERE e.attendance = 'late')::int AS late,
          count(*) FILTER (WHERE e.attendance = 'absent')::int AS absent
        FROM lesson_journal_entries e
        JOIN lesson_plans l ON l.id = e.lesson_id
        WHERE l.lesson_date BETWEEN $1::date AND $2::date
        GROUP BY e.student_id
      ) a ON a.student_id = s.id
      WHERE ${where.join(' AND ')}`;
    const select = `
      SELECT s.id, s.full_name AS "fullName", s.grade, g.id AS "groupId", g.name AS "groupName",
        COALESCE(a.lessons, 0) AS lessons, COALESCE(a.present, 0) AS present,
        COALESCE(a.late, 0) AS late, COALESCE(a.absent, 0) AS absent,
        CASE WHEN COALESCE(a.lessons, 0) = 0 THEN NULL
             ELSE round(((a.present + a.late)::numeric / a.lessons) * 100)::int END AS rate
      ${base}
      ORDER BY (a.lessons IS NULL), rate ASC NULLS LAST, s.full_name`;
    const [totals] = await this.dataSource.query(
      `SELECT count(*)::int AS students, COALESCE(sum(a.lessons), 0)::int AS lessons,
              COALESCE(sum(a.present + a.late), 0)::int AS attended, COALESCE(sum(a.absent), 0)::int AS absent
       ${base}`,
      params,
    );
    const summary = {
      ...totals,
      rate: totals.lessons ? Math.round((totals.attended / totals.lessons) * 100) : null,
    };
    if (!filters.paging) {
      return { summary, items: await this.dataSource.query(select, params) };
    }
    const items = await this.dataSource.query(`${select} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [
      ...params,
      filters.paging.pageSize,
      filters.paging.offset,
    ]);
    return { summary, ...toPaged(items, totals.students as number, filters.paging) };
  }

  /** Berilgan kuni kelmagan o'quvchilar va ota-ona telefoni/xabar holati. */
  async absentOn(date: string, groupId?: number) {
    const params: unknown[] = [date];
    let groupFilter = '';
    if (groupId) {
      params.push(groupId);
      groupFilter = `AND s.group_id = $2`;
    }
    const rows: Array<{
      id: number; fullName: string; groupName: string; note: string; phones: string[]; intakeId: string | null; notified: boolean;
    }> = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", g.name AS "groupName", e.note, s.intake_id AS "intakeId",
              ARRAY[i.father_phone, i.mother_phone, i.phone1, i.phone2] AS phones,
              EXISTS (SELECT 1 FROM notifications n WHERE n.student_id = s.intake_id AND n.kind = 'absence_notice'
                      AND n.status IN ('sent', 'logged') AND n.message LIKE '%' || $1::text || '%') AS notified
       FROM lesson_journal_entries e
       JOIN lesson_plans l ON l.id = e.lesson_id
       JOIN school_students s ON s.id = e.student_id
       JOIN school_groups g ON g.id = s.group_id
       LEFT JOIN student_intakes i ON i.id = s.intake_id
       WHERE e.attendance = 'absent' AND l.lesson_date = $1::date ${groupFilter}
       ORDER BY g.name, s.full_name`,
      params,
    );
    return rows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      groupName: row.groupName,
      note: row.note,
      notified: row.notified,
      canNotify: Boolean(row.intakeId && row.phones.some((phone) => normalizePhone(phone))),
    }));
  }

  /** Kelmagan o'quvchilarning ota-onasiga SMS (provayder sozlanmagan bo'lsa faqat jurnalga yoziladi). */
  async sendAbsenceNotices(dto: AbsenceNoticesDto, userId: number) {
    const absent = new Map((await this.absentOn(dto.date)).map((row) => [row.id, row]));
    const unknown = dto.studentIds.filter((id) => !absent.has(id));
    if (unknown.length === dto.studentIds.length) {
      throw new BadRequestException('Tanlangan o‘quvchilar shu kuni kelmaganlar ro‘yxatida yo‘q.');
    }
    const provider = this.getProvider();
    const { centerName } = await this.settingsService.get();
    const results: Array<{ studentId: number; fullName: string; status: string; reason: string }> = [];

    for (const id of dto.studentIds) {
      const row = absent.get(id);
      if (!row) continue;
      const [contact] = await this.dataSource.query(
        `SELECT s.intake_id AS "intakeId", i.father_phone, i.mother_phone, i.phone1, i.phone2
         FROM school_students s LEFT JOIN student_intakes i ON i.id = s.intake_id WHERE s.id = $1`,
        [id],
      );
      const phone =
        normalizePhone(contact?.father_phone) ?? normalizePhone(contact?.mother_phone) ?? normalizePhone(contact?.phone1) ?? normalizePhone(contact?.phone2);
      if (!contact?.intakeId || !phone) {
        results.push({ studentId: id, fullName: row.fullName, status: 'skipped', reason: 'Yaroqli telefon raqami yo‘q.' });
        continue;
      }
      if (row.notified) {
        results.push({ studentId: id, fullName: row.fullName, status: 'skipped', reason: 'Bu kun uchun xabar yuborilgan.' });
        continue;
      }
      const message = buildAbsenceMessage({ centerName, studentName: row.fullName, date: dto.date });
      let status: string;
      let reason = '';
      try {
        await provider.send(phone, message);
        status = provider.delivers ? 'sent' : 'logged';
      } catch (error) {
        status = 'failed';
        reason = error instanceof Error ? error.message : 'Noma’lum xato';
        this.logger.warn(`Davomat SMS yuborilmadi (${id}): ${reason}`);
      }
      await this.dataSource.query(
        `INSERT INTO notifications (student_id, kind, phone, message, provider, status, error, created_by)
         VALUES ($1, 'absence_notice', $2, $3, $4, $5, $6, $7)`,
        [contact.intakeId, phone, message, provider.name, status, reason, userId],
      );
      results.push({ studentId: id, fullName: row.fullName, status, reason });
    }
    const count = (status: string) => results.filter((r) => r.status === status).length;
    return {
      provider: provider.name,
      delivers: provider.delivers,
      summary: { sent: count('sent'), logged: count('logged'), failed: count('failed'), skipped: count('skipped') },
      results,
    };
  }
}

