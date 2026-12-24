import type { FilialScope } from '../filials/filial-scope.js';
import { userInScope } from '../filials/user-scope.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { levelAmount, resultKpiThousands, type KpiLevel } from '../kpi/kpi-rules.js';
import { type CreateTeacherResultDto, type FlagResultDto } from './teacher-results.dto.js';
import { GroupResultsService } from './group-results.service.js';

const TYPE_LABELS: Record<string, string> = {
  cefr: 'CEFR sertifikati', ielts: 'IELTS', toefl: 'TOEFL', milliy: 'Milliy sertifikat', olimpiada: 'Olimpiada / tanlov', boshqa: 'Boşqa natija',
};

const RESULT_SELECT = `
  SELECT id::text AS id, teacher_id AS "teacherId", teacher_name AS "teacherName", student_name AS "studentName",
         group_name AS "groupName", type_id AS "typeId", score, organization, certificate_no AS "certificateNo",
         exam_date::text AS "examDate", note,
         json_build_object('name', file_name, 'url', file_url) AS file,
         kpi, created_at AS "createdAt",
         CASE WHEN flag_at IS NULL THEN NULL
              ELSE json_build_object('reason', flag_reason, 'by', flag_by, 'at', flag_at) END AS flag
  FROM teacher_results`;

const WARNING_SELECT = `
  SELECT id::text AS id, teacher_id AS "teacherId", result_id::text AS "resultId", message,
         created_at AS "createdAt", read
  FROM teacher_result_warnings`;

@Injectable()
export class TeacherResultsService {
  constructor(private readonly dataSource: DataSource, private readonly groupResults: GroupResultsService) {}

  /** O'qituvchi faqat o'zining natija va ogohlantirishlarini ko'radi; admin/menejer — hammasini. */
  async list(actor: { sub: number; role: string }, scope: FilialScope) {
    if (actor.role === 'teacher') {
      const results = await this.dataSource.query(`${RESULT_SELECT} WHERE teacher_id = $1 ORDER BY created_at DESC, id DESC`, [actor.sub]);
      const warnings = await this.dataSource.query(`${WARNING_SELECT} WHERE teacher_id = $1 ORDER BY created_at DESC, id DESC`, [actor.sub]);
      return { results, warnings };
    }
    const teachers = `teacher_id IN (SELECT u.id FROM users u WHERE ${userInScope('u', '$1', scope)})`;
    const results = await this.dataSource.query(`${RESULT_SELECT} WHERE ${teachers} ORDER BY created_at DESC, id DESC`, [scope.ids]);
    const warnings = await this.dataSource.query(`${WARNING_SELECT} WHERE ${teachers} ORDER BY created_at DESC, id DESC`, [scope.ids]);
    return { results, warnings };
  }

  async create(dto: CreateTeacherResultDto, actor: { sub: number; role: string }) {
    const [{ today }] = await this.dataSource.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS today`);
    if (dto.examDate > today) throw new BadRequestException('Sana kelajakda bölişi mumkin emas.');
    let studentName = dto.studentName.trim().replace(/\s+/g, ' ');
    let groupName = dto.groupName.trim();
    if (dto.groupResultId) {
      // Ism va guruh ro'yxatdan olinadi: o'qituvchi boshqa o'quvchi nomini yoza olmaydi.
      const [linked] = await this.dataSource.query(
        `SELECT gr.student_name AS "studentName", g.name AS "groupName", gr.teacher_id AS "teacherId"
         FROM group_results gr JOIN groups g ON g.id = gr.group_id WHERE gr.id = $1`, [dto.groupResultId]);
      if (!linked || linked.teacherId !== actor.sub) throw new BadRequestException('O‘quvchi yozuvi topilmadi.');
      studentName = linked.studentName;
      groupName = linked.groupName;
    }
    const certificateNo = dto.certificateNo.trim();
    const [duplicate] = await this.dataSource.query(
      `SELECT id FROM teacher_results
       WHERE flag_at IS NULL AND type_id = $1
         AND ((($2 <> '') AND lower(btrim(certificate_no)) = lower($2))
              OR (lower(regexp_replace(btrim(student_name), '\\s+', ' ', 'g')) = lower($3) AND exam_date = $4::date))
       LIMIT 1`,
      [dto.typeId, certificateNo, studentName, dto.examDate],
    );
    if (duplicate) throw new ConflictException('Bu natija avval kiritilgan (sertifikat raqami yoki öquvçi/tur/sana mos keldi).');
    const [user] = await this.dataSource.query(`SELECT full_name FROM users WHERE id = $1`, [actor.sub]);
    const [rule] = await this.dataSource.query(`SELECT amount, active, levels FROM kpi_rules WHERE key = $1`, [`result_${dto.typeId}`]);
    let kpiAmount = 0;
    if (rule?.active) {
      const levels = (rule.levels ?? []) as KpiLevel[];
      if (levels.length > 0) {
        const byLevel = levelAmount(levels, dto.score);
        if (byLevel === null) throw new BadRequestException('Darajani röyxatdan tanlang.');
        kpiAmount = byLevel;
      } else {
        kpiAmount = rule.amount;
      }
    }
    const kpi = resultKpiThousands(kpiAmount);
    const row = await this.dataSource.transaction(async (db) => {
      const [inserted] = await db.query(
        `INSERT INTO teacher_results (teacher_id, teacher_name, student_name, group_name, type_id, score, organization,
                                      certificate_no, exam_date, note, file_url, file_name, kpi)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
        [actor.sub, user?.full_name ?? 'Öqituvçi', studentName, groupName, dto.typeId, dto.score.trim(),
          dto.organization.trim(), certificateNo, dto.examDate, dto.note.trim(), dto.fileUrl, dto.fileName.trim(), kpi],
      );
      if (dto.groupResultId) {
        await this.groupResults.attachResult(db, dto.groupResultId, Number(inserted.id), { typeId: dto.typeId, score: dto.score }, actor);
      }
      return inserted;
    });
    const [created] = await this.dataSource.query(`${RESULT_SELECT} WHERE id = $1`, [row.id]);
    return created;
  }

  /** Noto'g'ri deb belgilash: KPI bekor qilinadi (mijozda hisoblanadi), o'qituvchiga ogohlantirish yoziladi. */
  async flag(id: number, dto: FlagResultDto, actor: { sub: number }) {
    const reason = dto.reason.trim();
    if (reason.length < 5) throw new BadRequestException('Sababni kamida bir neça söz bilan yozing.');
    const [reviewer] = await this.dataSource.query(`SELECT full_name FROM users WHERE id = $1`, [actor.sub]);
    await this.dataSource.transaction(async (manager) => {
      const [target] = await manager.query(`SELECT teacher_id, student_name, type_id, kpi, flag_at FROM teacher_results WHERE id = $1 FOR UPDATE`, [id]);
      if (!target) throw new NotFoundException('Natija topilmadi.');
      if (target.flag_at) throw new ConflictException('Bu natija allaqaçon notöğri deb belgilangan.');
      await manager.query(`UPDATE teacher_results SET flag_reason = $2, flag_by = $3, flag_at = now() WHERE id = $1`,
        [id, reason, reviewer?.full_name ?? 'Administrator']);
      await manager.query(
        `INSERT INTO teacher_result_warnings (teacher_id, result_id, message) VALUES ($1, $2, $3)`,
        [target.teacher_id, id,
          `“${target.student_name}” (${TYPE_LABELS[target.type_id] ?? target.type_id}) natijasi notöğri deb topildi. Sabab: ${reason}. ${target.kpi} KPI bekor qilindi.`],
      );
      await this.groupResults.onResultFlagged(manager, id);
    });
    const [updated] = await this.dataSource.query(`${RESULT_SELECT} WHERE id = $1`, [id]);
    return updated;
  }

  async markWarningsRead(actor: { sub: number }) {
    await this.dataSource.query(`UPDATE teacher_result_warnings SET read = true WHERE teacher_id = $1 AND read = false`, [actor.sub]);
    return { ok: true };
  }
}
