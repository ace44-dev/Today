import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import type { UpdateApplicationDto, VacancyApplyDto } from './dto/application.dto.js';
import { parseVacancyAnswers, VACANCY_FORMS, VACANCY_POSITIONS } from './vacancy-forms.js';
import { tashkentClock } from './hr-attendance-logic.js';
import { normalizeUzPhone, splitFullName } from './hr-application-logic.js';
import { HrProbationService } from './hr-probation.service.js';
import { HrNotifyService } from './hr-notify.service.js';
import { applicationText, examAssignedText, leaveDecisionText, leaveRequestText, suspiciousReasons, suspiciousText } from './hr-notify-logic.js';
import { likeTerm } from '../common/pagination.js';

const COLUMNS = `
  a.id, a.full_name AS "fullName", a.phone, to_char(a.birth_date, 'YYYY-MM-DD') AS "birthDate", a.education, a.experience, a.about,
  a.status, a.note, a.employee_id AS "employeeId", a.created_at AS "createdAt",
  a.filial_id AS "filialId", f.name AS "filialName", a.department_id AS "departmentId", d.name AS "departmentName",
  a.position, a.answers`;

@Injectable()
export class HrApplicationsService {
  constructor(private readonly dataSource: DataSource, private readonly probation: HrProbationService, private readonly notify: HrNotifyService) {}

  // ---- Ochiq qism ----

  async publicForm() {
    const [filials, subjects] = await Promise.all([
      this.dataSource.query(`SELECT id, name FROM filials WHERE is_active ORDER BY id`),
      this.dataSource.query(`SELECT name FROM exam_subjects WHERE is_active ORDER BY sort, name`) as Promise<{ name: string }[]>,
    ]);
    return { filials, subjects: subjects.map((x) => x.name), positions: VACANCY_POSITIONS, forms: VACANCY_FORMS };
  }

  async applyAnketa(dto: VacancyApplyDto) {
    // Yashirin maydonni bot to'ldiradi: jim qabul qilgandek javob beramiz, hech narsa yozmaymiz.
    if (dto.website) return { ok: true, duplicate: false };
    const [filials, subjects] = await Promise.all([
      this.dataSource.query(`SELECT id, name FROM filials WHERE is_active ORDER BY id`) as Promise<{ id: number; name: string }[]>,
      this.dataSource.query(`SELECT name FROM exam_subjects WHERE is_active ORDER BY sort, name`) as Promise<{ name: string }[]>,
    ]);
    const locked = dto.lockedFilialId && filials.some((f) => f.id === dto.lockedFilialId) ? dto.lockedFilialId : null;
    const parsed = parseVacancyAnswers({ position: dto.position, answers: dto.answers }, {
      filialIds: filials.map((f) => f.id), filialName: (id) => filials.find((f) => f.id === id)?.name ?? '',
      subjects: subjects.map((x) => x.name), normalizePhone: normalizeUzPhone, lockedFilialId: locked, year: Number(tashkentClock(new Date()).date.slice(0, 4)),
    });
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    const a = parsed.value;
    // Shu raqamdan 30 kun ichida ko'rib chiqilmagan ariza bo'lsa, takror yozilmaydi.
    const open = await this.dataSource.query(
      `SELECT 1 FROM hr_applications WHERE phone = $1 AND status IN ('new','review') AND created_at > now() - interval '30 days'`, [a.phone]);
    if (open.length) return { ok: true, duplicate: true };
    await this.dataSource.query(
      `INSERT INTO hr_applications (filial_id, full_name, phone, education, experience, position, form_kind, answers)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [a.filialId, a.fullName, a.phone, a.education, a.experience, a.position, a.form, JSON.stringify(a.answers)],
    );
    void this.notify.toStaff(applicationText({ fullName: a.fullName, filialName: filials.find((f) => f.id === a.filialId)?.name ?? '', departmentName: a.position, phone: a.phone }))
      .catch(() => undefined);
    return { ok: true, duplicate: false };
  }

  // ---- HR ----

  async list(filter: { status?: string; q?: string }, scope: FilialScope) {
    const params: unknown[] = [scope.ids]; const where = [`a.filial_id = ANY($1::int[])`];
    if (filter.status) { params.push(filter.status); where.push(`a.status = $${params.length}`); }
    if (filter.q?.trim()) { params.push(likeTerm(filter.q)); where.push(`(tt_fold(a.full_name) LIKE $${params.length} OR a.phone LIKE $${params.length})`); }
    const [items, counts] = await Promise.all([
      this.dataSource.query(
        `SELECT ${COLUMNS} FROM hr_applications a JOIN filials f ON f.id = a.filial_id LEFT JOIN hr_departments d ON d.id = a.department_id
          WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC LIMIT 300`, params),
      this.dataSource.query(`SELECT status, count(*)::int AS n FROM hr_applications WHERE filial_id = ANY($1::int[]) GROUP BY status`, [scope.ids]),
    ]);
    const stats: Record<string, number> = { new: 0, review: 0, invited: 0, rejected: 0 };
    for (const row of counts as { status: string; n: number }[]) stats[row.status] = row.n;
    return { items, stats };
  }

  private async load(id: number, scope: FilialScope) {
    const rows = await this.dataSource.query(
      `SELECT a.id, a.status, a.full_name, a.phone, a.birth_date, a.education, a.filial_id, a.department_id, a.employee_id
         FROM hr_applications a WHERE a.id = $1 AND a.filial_id = ANY($2::int[])`, [id, scope.ids]);
    if (!rows.length) throw new NotFoundException('Ariza topilmadi');
    return rows[0] as Record<string, unknown> & { status: string; employee_id: number | null };
  }

  async update(id: number, dto: UpdateApplicationDto, userId: number, scope: FilialScope) {
    const row = await this.load(id, scope);
    if (row.status === 'invited') throw new BadRequestException('Taklif qilingan ariza o‘zgartirilmaydi, xodim kartasida davom eting');
    await this.dataSource.query(
      `UPDATE hr_applications SET status = COALESCE($2, status), note = COALESCE($3, note), reviewed_by = $4, updated_at = now() WHERE id = $1`,
      [id, dto.status ?? null, dto.note ?? null, userId]);
    return { id };
  }

  /** Nomzodni xodim kartasiga o'tkazadi (sinovda) va, sozlama yetarli bo'lsa, sinov davrini boshlaydi. */
  async invite(id: number, userId: number, scope: FilialScope, positionId?: number | null) {
    const app = await this.load(id, scope);
    if (app.status === 'invited') throw new ConflictException('Bu nomzod allaqachon sinovga taklif qilingan');
    const name = splitFullName(String(app.full_name));
    // Istalgan lavozim tanlanishi mumkin: bo'lim shu lavozimdan olinadi (arizada boshqa bo'lim yozilgan bo'lsa ham).
    let departmentId = (app.department_id as number | null) ?? null;
    if (positionId) {
      const [pos] = await this.dataSource.query(`SELECT department_id FROM hr_positions WHERE id = $1`, [positionId]);
      if (!pos) throw new BadRequestException('Lavozim topilmadi');
      departmentId = pos.department_id as number;
    }
    const created = await this.dataSource.transaction(async (m) => {
      const rows = await m.query(
        `INSERT INTO employees (last_name, first_name, middle_name, phone, birth_date, education, filial_id, department_id, position_id, status, pay_type, pay_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'probation', 'monthly', 0) RETURNING id`,
        [name.lastName, name.firstName, name.middleName, app.phone, app.birth_date, app.education, app.filial_id, departmentId, positionId ?? null],
      );
      await m.query(`UPDATE hr_applications SET status = 'invited', employee_id = $2, reviewed_by = $3, updated_at = now() WHERE id = $1`, [id, rows[0].id, userId]);
      return rows[0].id as number;
    });
    let probationStarted = false;
    try {
      await this.probation.start(created, {}, userId, scope, tashkentClock(new Date()).date);
      probationStarted = true;
    } catch {
      // Sinov sozlamasi (kun yoki kunlik summa) yo'q: HR kartada o'zi boshlaydi.
    }
    return { employeeId: created, probationStarted };
  }
}
