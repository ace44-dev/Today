import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type {
  AttachmentDto, ContactDto, CreateCaseDto, FailCaseDto, NoteDto, PromiseDto, ResolveCaseDto,
} from './legal.dto.js';

/** Bonus qoidasi: undirilgan summaning foizi, lekin kamida minimum. */
export const BONUS_PERCENT = 5;
export const BONUS_MIN = 30_000;
export const calcBonus = (recovered: number) => Math.max(BONUS_MIN, Math.round((recovered * BONUS_PERCENT) / 100));

const CASE_SELECT = `
  SELECT c.id::text AS id, c.source, c.category, c.priority, c.title, c.description,
         c.student_id::text AS "studentId", c.student_name AS "studentName", c.group_name AS "groupName",
         c.amount::float8 AS amount, c.status, c.created_by_name AS "createdByName",
         c.created_at AS "createdAt", c.updated_at AS "updatedAt", c.assignee_name AS "assigneeName",
         c.outcome, c.recovered_amount::float8 AS "recoveredAmount", c.resolved_at AS "resolvedAt",
         c.bonus::float8 AS bonus, c.bonus_paid_at AS "bonusPaidAt",
         COALESCE((SELECT json_agg(json_build_object('id', n.id::text, 'authorName', n.author_name, 'text', n.text, 'at', n.at) ORDER BY n.at, n.id)
                   FROM legal_case_notes n WHERE n.case_id = c.id), '[]'::json) AS notes,
         COALESCE((SELECT json_agg(json_build_object('id', a.id::text, 'url', a.url, 'name', a.name, 'authorName', a.author_name, 'at', a.at) ORDER BY a.at, a.id)
                   FROM legal_attachments a WHERE a.case_id = c.id), '[]'::json) AS attachments,
         json_build_object(
           'stage', c.stage, 'stageAt', c.stage_at,
           'promises', COALESCE((SELECT json_agg(json_build_object('id', p.id::text, 'date', p.promise_date::text, 'amount', p.amount::float8, 'status', p.status, 'createdAt', p.created_at) ORDER BY p.created_at DESC, p.id DESC)
                                 FROM legal_promises p WHERE p.case_id = c.id), '[]'::json),
           'contacts', COALESCE((SELECT json_agg(json_build_object('id', k.id::text, 'channel', k.channel, 'result', k.result, 'authorName', k.author_name, 'at', k.at) ORDER BY k.at DESC, k.id DESC)
                                 FROM legal_contacts k WHERE k.case_id = c.id), '[]'::json)
         ) AS collection
  FROM legal_cases c`;

@Injectable()
export class LegalService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  list(scope: FilialScope) {
    return this.dataSource.query(`${CASE_SELECT} WHERE c.filial_id = ANY($1::int[]) ORDER BY c.created_at DESC, c.id DESC`, [scope.ids]);
  }

  private async get(id: number) {
    const [item] = await this.dataSource.query(`${CASE_SELECT} WHERE c.id = $1`, [id]);
    if (!item) throw new NotFoundException('Şikoyat topilmadi.');
    return item;
  }

  private async nameOf(userId: number): Promise<string> {
    const [row] = await this.dataSource.query(`SELECT full_name FROM users WHERE id = $1`, [userId]);
    return row?.full_name ?? 'Xodim';
  }

  private touch = `updated_at = now()`;

  async create(dto: CreateCaseDto, userId: number, scope: FilialScope) {
    // Shikoyat o'quvchi filialiga tegishli; o'quvchi ko'rsatilmasa — joriy tanlangan filialga.
    let filialId: number;
    if (dto.studentId) {
      const [student] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM student_intakes WHERE id = $1 AND filial_id = ANY($2::int[])`, [dto.studentId, scope.ids]);
      if (!student) throw new NotFoundException('Öquvçi topilmadi.');
      filialId = student.filialId;
    } else {
      filialId = writeFilial(scope);
    }
    if (dto.studentId) {
      const [open] = await this.dataSource.query(
        `SELECT 1 FROM legal_cases WHERE student_id = $1 AND category = $2 AND status IN ('new', 'in_progress')`,
        [dto.studentId, dto.category],
      );
      if (open) throw new ConflictException('Bu öquvçi böyiça oçiq şikoyat allaqaçon yuborilgan.');
    }
    const rows = await this.dataSource.query(
      `INSERT INTO legal_cases (source, category, priority, title, description, student_id, student_name, group_name, amount, created_by, created_by_name, filial_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id`,
      [
        dto.source, dto.category, dto.priority ?? 'normal', dto.title.trim(), dto.description?.trim() ?? '',
        dto.studentId ?? null, dto.studentName.trim(), dto.groupName?.trim() ?? '', Math.round(dto.amount),
        userId, await this.nameOf(userId), filialId,
      ],
    );
    return this.get(rows[0].id);
  }

  async take(id: number, userId: number) {
    const name = await this.nameOf(userId);
    await this.mustUpdate(
      `UPDATE legal_cases SET status = 'in_progress', assignee_name = COALESCE(assignee_name, $2), ${this.touch}
       WHERE id = $1 AND status IN ('new', 'in_progress') RETURNING id`,
      [id, name],
      'Şikoyat topilmadi yoki allaqaçon yopilgan.',
    );
    return this.get(id);
  }

  async addNote(id: number, dto: NoteDto, userId: number) {
    await this.get(id);
    await this.dataSource.query(`INSERT INTO legal_case_notes (case_id, author_name, text) VALUES ($1, $2, $3)`, [
      id, await this.nameOf(userId), dto.text.trim(),
    ]);
    await this.dataSource.query(`UPDATE legal_cases SET ${this.touch} WHERE id = $1`, [id]);
    return this.get(id);
  }

  async resolve(id: number, dto: ResolveCaseDto, userId: number) {
    const current = await this.get(id);
    if (current.status === 'resolved' || current.status === 'failed') throw new BadRequestException('Şikoyat allaqaçon yopilgan.');
    if (dto.outcome !== 'withdrawn' && dto.recoveredAmount <= 0) {
      throw new BadRequestException('Undirilgan yoki kelişilgan summani kiriting.');
    }
    const name = await this.nameOf(userId);
    const note = dto.note?.trim();
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE legal_cases SET status = 'resolved', assignee_name = COALESCE(assignee_name, $2), outcome = $3,
                recovered_amount = $4, resolved_at = now(), bonus = $5, ${this.touch}
         WHERE id = $1`,
        [id, name, dto.outcome, Math.round(dto.recoveredAmount), calcBonus(dto.recoveredAmount || current.amount)],
      );
      if (note) {
        await manager.query(`INSERT INTO legal_case_notes (case_id, author_name, text) VALUES ($1, $2, $3)`, [id, name, `Hal qilindi: ${note}`]);
      }
    });
    return this.get(id);
  }

  async fail(id: number, dto: FailCaseDto, userId: number) {
    const current = await this.get(id);
    if (current.status === 'resolved' || current.status === 'failed') throw new BadRequestException('Şikoyat allaqaçon yopilgan.');
    const name = await this.nameOf(userId);
    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE legal_cases SET status = 'failed', assignee_name = COALESCE(assignee_name, $2), resolved_at = now(), bonus = 0, ${this.touch} WHERE id = $1`,
        [id, name],
      );
      await manager.query(`INSERT INTO legal_case_notes (case_id, author_name, text) VALUES ($1, $2, $3)`, [id, name, `Hal bölmadi: ${dto.reason.trim()}`]);
    });
    return this.get(id);
  }

  async reopen(id: number) {
    const current = await this.get(id);
    if (current.bonusPaidAt) throw new BadRequestException('Bonusi tölangan şikoyatni qayta oçib bölmaydi.');
    await this.dataSource.query(
      `UPDATE legal_cases SET status = 'in_progress', outcome = NULL, recovered_amount = 0, resolved_at = NULL, bonus = 0, ${this.touch} WHERE id = $1`,
      [id],
    );
    return this.get(id);
  }

  async markBonusPaid(id: number) {
    await this.mustUpdate(
      `UPDATE legal_cases SET bonus_paid_at = COALESCE(bonus_paid_at, now()), ${this.touch}
       WHERE id = $1 AND status = 'resolved' AND bonus > 0 RETURNING id`,
      [id],
      'Bonus tölaş uçun hal qilingan şikoyat topilmadi.',
    );
    return this.get(id);
  }

  // ---- Undirish: bosqich, aloqa, va'da ----

  async setStage(id: number, stage: string) {
    await this.mustUpdate(
      `UPDATE legal_cases SET stage = $2::varchar, stage_at = CASE WHEN stage = $2::varchar THEN stage_at ELSE now() END, ${this.touch} WHERE id = $1 RETURNING id`,
      [id, stage],
      'Şikoyat topilmadi.',
    );
    return this.get(id);
  }

  async addContact(id: number, dto: ContactDto, userId: number) {
    await this.get(id);
    await this.dataSource.query(`INSERT INTO legal_contacts (case_id, channel, result, author_name) VALUES ($1, $2, $3, $4)`, [
      id, dto.channel, dto.result.trim(), await this.nameOf(userId),
    ]);
    return this.get(id);
  }

  async addPromise(id: number, dto: PromiseDto) {
    await this.get(id);
    await this.dataSource.query(`INSERT INTO legal_promises (case_id, promise_date, amount) VALUES ($1, $2, $3)`, [id, dto.date, Math.round(dto.amount)]);
    return this.get(id);
  }

  async setPromiseStatus(id: number, promiseId: number, status: string) {
    await this.mustUpdate(
      `UPDATE legal_promises SET status = $3 WHERE id = $2 AND case_id = $1 RETURNING id`,
      [id, promiseId, status],
      'Va‘da topilmadi.',
    );
    return this.get(id);
  }

  // ---- Hujjatlar ----

  async addAttachment(id: number, dto: AttachmentDto, userId: number) {
    await this.get(id);
    await this.dataSource.query(`INSERT INTO legal_attachments (case_id, url, name, author_name) VALUES ($1, $2, $3, $4)`, [
      id, dto.url, dto.name?.trim() ?? '', await this.nameOf(userId),
    ]);
    return this.get(id);
  }

  async removeAttachment(id: number, attachmentId: number) {
    const rows = returnedRows<{ url: string }>(
      await this.dataSource.query(`DELETE FROM legal_attachments WHERE id = $2 AND case_id = $1 RETURNING url`, [id, attachmentId]),
    );
    if (!rows.length) throw new NotFoundException('Hujjat topilmadi.');
    await this.uploads.remove(rows[0].url);
    return this.get(id);
  }

  private async mustUpdate(sql: string, params: unknown[], message: string) {
    const rows = returnedRows(await this.dataSource.query(sql, params));
    if (!rows.length) throw new NotFoundException(message);
  }
}
