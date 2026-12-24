import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IsInt, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import type { FilialScope } from '../filials/filial-scope.js';

export class CreateTransferDto {
  @IsUUID()
  studentId: string;

  @IsInt()
  toFilialId: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class DecideTransferDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

const SELECT = `
  SELECT t.id, t.student_id AS "studentId", s.full_name AS "studentName",
         t.from_filial_id AS "fromFilialId", ff.name AS "fromFilial",
         t.to_filial_id AS "toFilialId", tf.name AS "toFilial",
         t.status, t.note, t.decision_note AS "decisionNote",
         t.created_at AS "createdAt", t.decided_at AS "decidedAt",
         ru.full_name AS "requestedBy", du.full_name AS "decidedBy"
  FROM student_transfers t
  JOIN student_intakes s ON s.id = t.student_id
  JOIN filials ff ON ff.id = t.from_filial_id
  JOIN filials tf ON tf.id = t.to_filial_id
  LEFT JOIN users ru ON ru.id = t.requested_by
  LEFT JOIN users du ON du.id = t.decided_by`;

type Db = Pick<EntityManager, 'query'>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const firstRow = (result: unknown): any => returnedRows<any>(result)[0];

/**
 * O'quvchini bir filialdan ikkinchisiga ko'chirish. Yuboruvchi filial menejeri so'rov beradi,
 * qabul qiluvchi filial menejeri tasdiqlaydi. Tasdiqlangach o'quvchi anketasi, jurnal yozuvi va
 * xaridlari yangi filialga o'tadi; eski guruhlaridan chiqariladi. To'lovlar o'z filialida qoladi
 * (tushum eski filialga yoziladi), o'quvchi kartasida esa hammasi ko'rinadi.
 */
@Injectable()
export class StudentTransfersService {
  constructor(private readonly dataSource: DataSource) {}

  /** `incoming` — menga kelayotganlar, `outgoing` — mendan ketayotganlar; ikkalasi ham tarixi bilan. */
  async list(scope: FilialScope, direction: 'incoming' | 'outgoing', status?: string) {
    const column = direction === 'incoming' ? 't.to_filial_id' : 't.from_filial_id';
    const params: unknown[] = [scope.allowed];
    let where = `${column} = ANY($1::int[])`;
    if (status) {
      params.push(status);
      where += ` AND t.status = $2`;
    }
    return this.dataSource.query(`${SELECT} WHERE ${where} ORDER BY (t.status = 'pending') DESC, t.created_at DESC LIMIT 200`, params);
  }

  /** Ko'chirish mumkin bo'lgan faol filiallar (o'quvchi hozirgi filialini klient chiqarib tashlaydi). */
  targets() {
    return this.dataSource.query(`SELECT id, name FROM filials WHERE is_active ORDER BY id`);
  }

  /** Menejer o'z filialidagi o'quvchi uchun so'rov yuboradi. */
  async create(dto: CreateTransferDto, scope: FilialScope, userId: number) {
    const student = firstRow(await this.dataSource.query(
      `SELECT id, full_name AS "fullName", filial_id AS "filialId" FROM student_intakes WHERE id = $1`, [dto.studentId]));
    if (!student) throw new NotFoundException('Öquvçi topilmadi.');
    if (!scope.allowed.includes(Number(student.filialId))) throw new ForbiddenException('Bu öquvçi sizning filialingizda emas.');
    if (Number(student.filialId) === dto.toFilialId) throw new BadRequestException('Öquvçi allaqaçon şu filialda.');
    const target = firstRow(await this.dataSource.query(`SELECT id FROM filials WHERE id = $1 AND is_active`, [dto.toFilialId]));
    if (!target) throw new BadRequestException('Filial topilmadi yoki faol emas.');
    const open = firstRow(await this.dataSource.query(`SELECT id FROM student_transfers WHERE student_id = $1 AND status = 'pending'`, [dto.studentId]));
    if (open) throw new ConflictException('Bu öquvçi uçun ko‘çirişga so‘rov allaqaçon yuborilgan.');
    const created = firstRow(await this.dataSource.query(
      `INSERT INTO student_transfers (student_id, from_filial_id, to_filial_id, note, requested_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [dto.studentId, student.filialId, dto.toFilialId, (dto.note ?? '').trim().slice(0, 300), userId]));
    await this.notify(this.dataSource, dto.toFilialId, 'Öquvçi ko‘çirişi so‘ralmoqda',
      `${student.fullName} ni sizning filialingizga ko‘çirişni so‘rașmoqda. “Ko‘çirişlar” bölimida tasdiqlang.`);
    return this.one(created.id);
  }

  /** Qabul qiluvchi filial menejeri tasdiqlaydi: o'quvchi ma'lumoti bilan yangi filialga o'tadi. */
  async approve(id: number, dto: DecideTransferDto, scope: FilialScope, userId: number) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lock(manager, id);
      if (!scope.allowed.includes(Number(row.to_filial_id))) throw new ForbiddenException('Bu so‘rovni qabul qiluvchi filial menejeri tasdiqlaydi.');
      const student = firstRow(await manager.query(`SELECT filial_id AS "filialId" FROM student_intakes WHERE id = $1 FOR UPDATE`, [row.student_id]));
      if (!student || Number(student.filialId) !== Number(row.from_filial_id)) throw new ConflictException('Öquvçi filiali o‘zgargan, so‘rov eskirgan. Yangisini yuboring.');

      // Eski filialdagi guruhlardan chiqariladi (sabab jurnalda qoladi).
      const left = returnedRows(await manager.query(`DELETE FROM group_members WHERE student_id = $1 RETURNING group_id`, [row.student_id]));
      for (const member of left) {
        await manager.query(
          `INSERT INTO group_departures (group_id, student_id, reason, reasons, note, removed_by) VALUES ($1, $2, 'other', ARRAY['other']::varchar[], $3, $4)`,
          [member.group_id, row.student_id, 'Filialga ko‘çirildi', userId]);
      }
      await manager.query(`UPDATE school_students SET is_active = false WHERE intake_id = $1`, [row.student_id]);
      await manager.query(
        `UPDATE student_intakes SET filial_id = $2,
                status = CASE WHEN jsonb_array_length(test_results) > 0 THEN 'tested' ELSE 'waiting' END
         WHERE id = $1`, [row.student_id, row.to_filial_id]);
      await manager.query(`UPDATE school_students SET filial_id = $2 WHERE intake_id = $1`, [row.student_id, row.to_filial_id]);
      await manager.query(
        `UPDATE purchases SET filial_id = $2 WHERE student_id IN (SELECT id FROM school_students WHERE intake_id = $1)`,
        [row.student_id, row.to_filial_id]);
      await manager.query(
        `UPDATE student_transfers SET status = 'approved', decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`,
        [id, userId, (dto.note ?? '').trim().slice(0, 300)]);
      await this.notify(manager, Number(row.from_filial_id), 'Ko‘çiriş tasdiqlandi', `${row.full_name} ${row.to_name} filialiga ötkazildi.`);
    });
    return this.one(id);
  }

  async reject(id: number, dto: DecideTransferDto, scope: FilialScope, userId: number) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lock(manager, id);
      if (!scope.allowed.includes(Number(row.to_filial_id))) throw new ForbiddenException('Bu so‘rovni qabul qiluvchi filial menejeri hal qiladi.');
      await manager.query(
        `UPDATE student_transfers SET status = 'rejected', decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`,
        [id, userId, (dto.note ?? '').trim().slice(0, 300)]);
      await this.notify(manager, Number(row.from_filial_id), 'Ko‘çiriş rad etildi', `${row.full_name} ni ${row.to_name} filialiga ko‘çirişga rad javobi berildi.`);
    });
    return this.one(id);
  }

  /** Yuboruvchi filial o'z so'rovini qaytarib oladi. */
  async cancel(id: number, scope: FilialScope) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lock(manager, id);
      if (!scope.allowed.includes(Number(row.from_filial_id))) throw new ForbiddenException('Bu so‘rovni yuboruvçi filial qaytaradi.');
      await manager.query(`UPDATE student_transfers SET status = 'cancelled', decided_at = now() WHERE id = $1`, [id]);
    });
    return this.one(id);
  }

  private async lock(manager: EntityManager, id: number) {
    const row = firstRow(await manager.query(
      `SELECT t.*, s.full_name, tf.name AS to_name FROM student_transfers t
       JOIN student_intakes s ON s.id = t.student_id JOIN filials tf ON tf.id = t.to_filial_id
       WHERE t.id = $1 FOR UPDATE OF t`, [id]));
    if (!row) throw new NotFoundException('So‘rov topilmadi.');
    if (row.status !== 'pending') throw new ConflictException('So‘rov allaqaçon hal qilingan.');
    return row;
  }

  private async one(id: number) {
    return firstRow(await this.dataSource.query(`${SELECT} WHERE t.id = $1`, [id]));
  }

  /** Filial menejerlariga bildirishnoma. */
  private async notify(db: Db, filialId: number, title: string, body: string) {
    await db.query(
      `INSERT INTO user_notifications (user_id, kind, title, body)
       SELECT id, 'student_transfer', $2, $3 FROM users WHERE role = 'manager' AND is_active AND filial_id = $1`,
      [filialId, title, body]);
  }
}
