import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { phoneQrUrl, phoneStateOf, summarizePhones, type PhoneRow } from './phone-box.js';

type ReportRow = PhoneRow & {
  studentId: number; fullName: string; groupId: number; groupName: string; reasonBy: string | null;
};

/** Telefon qutisi: menejer va Yoshulli uchun kunlik hisobot, QR havolasi va o'quvchining telefon javoblari. */
@Injectable()
export class PhonesService {
  constructor(private readonly dataSource: DataSource, private readonly config: ConfigService) {}

  qrUrl(): string | null {
    const bot = this.config.get<string>('TELEGRAM_BOT_USERNAME')?.trim();
    return bot ? phoneQrUrl(bot) : null;
  }

  /** Shu kuni darsi bor yoki telefon topshirgan o'quvchilar. Kelmaganlar va telefoni yo'qlar hisobga kirmaydi. */
  async report(day: string, scope: FilialScope) {
    const rows: ReportRow[] = await this.dataSource.query(`
      SELECT s.id AS "studentId", s.full_name AS "fullName", g.id AS "groupId", g.name AS "groupName",
             e.attendance, ph.handed_at AS "handedAt", ph.reason, i.has_phone AS "hasPhone", i.brings_phone AS "bringsPhone",
             u.full_name AS "reasonBy"
        FROM school_students s
        JOIN school_groups g ON g.id = s.group_id
        LEFT JOIN lesson_plans l ON l.group_id = g.id AND l.lesson_date = $1
        LEFT JOIN lesson_journal_entries e ON e.lesson_id = l.id AND e.student_id = s.id
        LEFT JOIN phone_handins ph ON ph.student_id = s.id AND ph.day = $1
        LEFT JOIN student_intakes i ON i.id = s.intake_id
        LEFT JOIN users u ON u.id = ph.reason_by
       WHERE s.is_active = true AND g.filial_id = ANY($2::int[]) AND (l.id IS NOT NULL OR ph.id IS NOT NULL)
       ORDER BY g.name, s.full_name
    `, [day, scope.ids]);
    const students = rows
      .map((row) => ({ ...row, studentId: Number(row.studentId), groupId: Number(row.groupId), state: phoneStateOf(row) }))
      .filter((row) => row.state !== 'skip');
    return {
      day,
      qrUrl: this.qrUrl(),
      summary: summarizePhones(students.map((row) => row.state)),
      students: students.map(({ studentId, fullName, groupId, groupName, state, handedAt, reasonBy }) => ({
        studentId, fullName, groupId, groupName, state, handedAt, reasonBy,
      })),
    };
  }

  /** O'quvchi kartasidan: shaxsiy telefoni bormi va olib keladimi. */
  async setAnswers(studentId: number, hasPhone: boolean | null, bringsPhone: boolean | null, scope: FilialScope) {
    const [student] = await this.dataSource.query(
      `SELECT s.intake_id AS "intakeId" FROM school_students s JOIN school_groups g ON g.id = s.group_id
        WHERE s.id = $1 AND g.filial_id = ANY($2::int[])`, [studentId, scope.ids],
    );
    if (!student) throw new NotFoundException('Öquvçi topilmadi.');
    if (!student.intakeId) throw new BadRequestException('Bu öquvçining anketasi yöq.');
    const brings = hasPhone === false ? false : bringsPhone;
    await this.dataSource.query(
      `UPDATE student_intakes SET has_phone = $2, brings_phone = $3 WHERE id = $1`, [student.intakeId, hasPhone, brings],
    );
    return { hasPhone, bringsPhone: brings };
  }
}
