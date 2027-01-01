import type { FilialScope } from '../filials/filial-scope.js';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, Matches } from 'class-validator';
import { Type } from 'class-transformer';
import { DataSource } from 'typeorm';
import { normalizePhone } from '../notifications/notification-message.js';
import { createSmsProvider, type SmsProvider } from '../notifications/sms-provider.js';
import { likeTerm, toPaged, type PageParams } from '../common/pagination.js';
import { SettingsService } from '../settings/settings.service.js';
import { absenceContacts, type ExtraPhones } from './absence-contacts.js';
import { contactNoteError, contactOnTime } from './absence-rules.js';
import { awardKpi } from '../kpi/kpi-rules.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Necha dars ketma-ket kelmasa menejerga ko'rsatiladi (ekranda 2 dan 10 gacha tanlanadi). */
export const DEFAULT_ABSENCE_STREAK = 3;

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

  groups(scope: FilialScope) {
    return this.dataSource.query(`SELECT id, name FROM school_groups WHERE filial_id = ANY($1::int[]) ORDER BY name`, [scope.ids]);
  }

  /** O'quvchilar kesimida davomat: davr ichida jurnalga yozilgan darslar bo'yicha. */
  async report(filters: { from: string; to: string; groupId?: number; q?: string; paging: PageParams | null }, scope: FilialScope) {
    const params: unknown[] = [filters.from, filters.to, scope.ids];
    const where = ['s.is_active = true', 'g.filial_id = ANY($3::int[])'];
    if (filters.groupId) {
      params.push(filters.groupId);
      where.push(`s.group_id = $${params.length}`);
    }
    const term = likeTerm(filters.q);
    if (term) {
      params.push(term);
      where.push(`tt_fold(s.full_name) LIKE $${params.length}`);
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
  async absentOn(date: string, groupId: number | undefined, scope: FilialScope) {
    const params: unknown[] = [date, scope.ids];
    let groupFilter = 'AND g.filial_id = ANY($2::int[])';
    if (groupId) {
      params.push(groupId);
      groupFilter += ` AND s.group_id = $3`;
    }
    const rows: Array<{
      id: number; fullName: string; groupName: string; note: string; phones: string[]; intakeId: string | null; notified: boolean;
      roomName: string | null; start: string | null; fatherName: string; motherName: string; extra: ExtraPhones | null;
      entryId: number; contactNote: string | null; contactAt: string | null; contactByName: string | null; contactDeadline: string | null;
    }> = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", g.name AS "groupName", e.note, s.intake_id AS "intakeId",
              e.id AS "entryId", e.contact_note AS "contactNote", e.contact_at AS "contactAt", cu.full_name AS "contactByName",
              l.attendance_at + make_interval(mins => (SELECT contact_minutes FROM attendance_settings WHERE id = 1)) AS "contactDeadline",
              ARRAY[i.father_phone, i.mother_phone, i.phone1, i.phone2] AS phones,
              i.father_name AS "fatherName", i.mother_name AS "motherName", i.extra_phones AS extra,
              rm.name AS "roomName",
              (SELECT to_char(min((slot->>'start_time')::time), 'HH24:MI') FROM jsonb_array_elements(g.schedule) slot
               WHERE (slot->>'day_of_week')::int = extract(isodow FROM l.lesson_date)::int) AS start,
              EXISTS (SELECT 1 FROM notifications n WHERE n.student_id = s.intake_id AND n.kind = 'absence_notice'
                      AND n.status IN ('sent', 'logged') AND n.message LIKE '%' || $1::text || '%') AS notified
       FROM lesson_journal_entries e
       JOIN lesson_plans l ON l.id = e.lesson_id
       JOIN school_students s ON s.id = e.student_id
       JOIN school_groups g ON g.id = s.group_id
       LEFT JOIN groups ag ON ag.id = g.admin_group_id
       LEFT JOIN rooms rm ON rm.id = ag.room_id
       LEFT JOIN student_intakes i ON i.id = s.intake_id
       LEFT JOIN users cu ON cu.id = e.contact_by
       WHERE e.attendance = 'absent' AND l.lesson_date = $1::date ${groupFilter}
       ORDER BY g.name, s.full_name`,
      params,
    );
    return rows.map((row) => ({
      id: row.id,
      fullName: row.fullName,
      groupName: row.groupName,
      roomName: row.roomName,
      start: row.start,
      note: row.note,
      notified: row.notified,
      entryId: row.entryId,
      contactNote: row.contactNote,
      contactAt: row.contactAt,
      contactByName: row.contactByName,
      contactDeadline: row.contactDeadline,
      canNotify: Boolean(row.intakeId && row.phones.some((phone) => normalizePhone(phone))),
      contacts: absenceContacts({
        phone1: row.phones[2], phone2: row.phones[3], fatherPhone: row.phones[0], motherPhone: row.phones[1],
        fatherName: row.fatherName, motherName: row.motherName, extra: row.extra,
      }),
    }));
  }

  /**
   * "Bog'lanish kerak": menejer kelmagan o'quvchi (yoki ota-onasi) bilan gaplashib izoh yozadi.
   * Birinchi izoh davomat olinganidan keyin belgilangan daqiqa ichida yozilsa — yozgan menejerga KPI (qoida faqat menejer roliga).
   */
  async saveContact(entryId: number, note: string, actor: { sub: number; role: string }, scope: FilialScope) {
    const problem = contactNoteError(note);
    if (problem) throw new BadRequestException(problem);
    const [row]: { id: number; attendanceAt: Date | null; contactAt: Date | null; studentName: string; minutes: number }[] = await this.dataSource.query(
      `SELECT e.id, l.attendance_at AS "attendanceAt", e.contact_at AS "contactAt", s.full_name AS "studentName",
              (SELECT contact_minutes FROM attendance_settings WHERE id = 1) AS minutes
         FROM lesson_journal_entries e
         JOIN lesson_plans l ON l.id = e.lesson_id
         JOIN school_students s ON s.id = e.student_id
         JOIN school_groups g ON g.id = l.group_id
        WHERE e.id = $1 AND e.attendance = 'absent' AND g.filial_id = ANY($2::int[])`,
      [entryId, scope.ids],
    );
    if (!row) throw new NotFoundException('Kelmagan öquvçi topilmadi.');
    await this.dataSource.query(
      `UPDATE lesson_journal_entries SET contact_note = $2, contact_by = $3, contact_at = coalesce(contact_at, now()) WHERE id = $1`,
      [entryId, note.trim(), actor.sub],
    );
    const onTime = !row.contactAt && row.attendanceAt !== null && contactOnTime(new Date(), new Date(row.attendanceAt), Number(row.minutes));
    if (onTime) {
      await awardKpi(this.dataSource, { userId: actor.sub, ruleKey: 'absence_contact', refType: 'journal_entry', refId: entryId, label: `${row.studentName}: kelmagani sababi aniqlandi` });
    }
    return { ok: true, onTime };
  }

  /**
   * Ketma-ket `minStreak` va undan ko'p dars kelmagan faol o'quvchilar. Faqat davomat olingan darslar sanaladi,
   * oxirgi darsdan boshlab: kelgan yoki kechikkan dars ketma-ketlikni uzadi.
   */
  async absenceStreaks(minStreak: number, groupId: number | undefined, scope: FilialScope) {
    const params: unknown[] = [minStreak, scope.ids];
    let groupFilter = 'AND s.group_id IN (SELECT id FROM school_groups WHERE filial_id = ANY($2::int[]))';
    if (groupId) {
      params.push(groupId);
      groupFilter += ' AND s.group_id = $3';
    }
    const rows: Array<{
      id: number; intakeId: string | null; fullName: string; groupId: number; groupName: string;
      streak: number; lastAttended: string | null; since: string; phones: Array<string | null>;
    }> = await this.dataSource.query(
      `WITH taken AS (
         SELECT s.id AS sid, l.lesson_date, COALESCE(e.attendance, 'present') AS att,
                ROW_NUMBER() OVER (PARTITION BY s.id ORDER BY l.lesson_date DESC) AS rn
         FROM school_students s
         JOIN lesson_plans l ON l.group_id = s.group_id AND l.attendance_at IS NOT NULL
         LEFT JOIN lesson_journal_entries e ON e.lesson_id = l.id AND e.student_id = s.id
         WHERE s.is_active ${groupFilter}
       ), streaks AS (
         SELECT sid,
                COALESCE(MIN(rn) FILTER (WHERE att <> 'absent'), MAX(rn) + 1) - 1 AS streak,
                to_char(MAX(lesson_date) FILTER (WHERE att <> 'absent'), 'YYYY-MM-DD') AS "lastAttended"
         FROM taken GROUP BY sid
       )
       SELECT s.id, s.intake_id AS "intakeId", s.full_name AS "fullName", g.id AS "groupId", g.name AS "groupName",
              st.streak::int AS streak, st."lastAttended", to_char(since.lesson_date, 'YYYY-MM-DD') AS since,
              ARRAY[i.phone1, i.father_phone, i.mother_phone] AS phones
       FROM streaks st
       JOIN school_students s ON s.id = st.sid
       JOIN school_groups g ON g.id = s.group_id
       JOIN taken since ON since.sid = st.sid AND since.rn = st.streak
       LEFT JOIN student_intakes i ON i.id = s.intake_id
       WHERE st.streak >= $1
       ORDER BY st.streak DESC, s.full_name`,
      params,
    );
    return rows.map((row) => ({
      id: row.id,
      intakeId: row.intakeId,
      fullName: row.fullName,
      groupId: row.groupId,
      groupName: row.groupName,
      streak: row.streak,
      since: row.since,
      lastAttended: row.lastAttended,
      phones: [...new Set(row.phones.filter((phone): phone is string => Boolean(phone && phone.trim())))].slice(0, 2),
    }));
  }

  /** Kelmagan o'quvchilarning ota-onasiga SMS (provayder sozlanmagan bo'lsa faqat jurnalga yoziladi). */
  async sendAbsenceNotices(dto: AbsenceNoticesDto, userId: number, scope: FilialScope) {
    const absent = new Map((await this.absentOn(dto.date, undefined, scope)).map((row) => [row.id, row]));
    const unknown = dto.studentIds.filter((id) => !absent.has(id));
    if (unknown.length === dto.studentIds.length) {
      throw new BadRequestException('Tanlangan öquvçilar şu kuni kelmaganlar röyxatida yöq.');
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
        results.push({ studentId: id, fullName: row.fullName, status: 'skipped', reason: 'Yaroqli telefon raqami yöq.' });
        continue;
      }
      if (row.notified) {
        results.push({ studentId: id, fullName: row.fullName, status: 'skipped', reason: 'Bu kun uçun xabar yuborilgan.' });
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

