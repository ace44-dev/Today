import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';

/** Planshet shuncha soniya signal bermasa "o'chiq" hisoblanadi. */
export const TABLET_ONLINE_SECONDS = 15;
const CEFR = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

export class PingTabletDto {
  /** Qurilmaning o'zi yaratgan doimiy identifikator (localStorage). */
  @IsString()
  @MinLength(8)
  @MaxLength(64)
  deviceId: string;
}

export class AssignTabletDto {
  @IsUUID()
  studentId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  subject: string;

  @IsIn(['placement', 'cefr'])
  mode: 'placement' | 'cefr';

  /** `cefr` rejimida majburiy. */
  @IsOptional()
  @IsIn(CEFR)
  cefr?: (typeof CEFR)[number];
}

export class CreateTabletDto {
  @IsString() @MinLength(1) @MaxLength(60) name: string;

  /** `qabul` — abituriyent testi, `imtihon` — guruh imtihoni (faqat imtihon o'tadigan filialda). */
  @IsIn(['qabul', 'imtihon']) kind: 'qabul' | 'imtihon';
}

export class RenameTabletDto {
  @IsString() @MinLength(1) @MaxLength(60) name: string;
}

export class TabletPhaseDto {
  @IsIn(['psych', 'done'])
  phase: 'psych' | 'done';
}

const SELECT = `
  SELECT id, name, kind, filial_id AS "filialId",
         (last_seen IS NOT NULL AND last_seen > now() - make_interval(secs => ${TABLET_ONLINE_SECONDS})) AS online,
         device_id AS "deviceId",
         CASE WHEN student_id IS NULL THEN NULL ELSE json_build_object(
           'studentId', student_id, 'studentName', student_name, 'subject', subject,
           'mode', mode, 'cefr', cefr, 'phase', phase, 'startedAt', started_at, 'sittingId', sitting_id,
           'sittingStatus', (SELECT s.status FROM exam_sittings s WHERE s.id = exam_tablets.sitting_id)) END AS assignment
  FROM exam_tablets`;

@Injectable()
export class ExamTabletsService {
  constructor(private readonly dataSource: DataSource) {}

  /** Qurilma identifikatori boshqalarga ko'rsatilmaydi. */
  private publicRow(row: { id: number; name: string; kind: string; filialId: number; online: boolean; deviceId: string | null; assignment: unknown }, deviceId?: string) {
    return { id: row.id, name: row.name, kind: row.kind, filialId: row.filialId, online: row.online, mine: Boolean(deviceId) && row.deviceId === deviceId, assignment: row.assignment };
  }

  /** `deviceId` berilsa, shu qurilmaga tegishli planshet `mine: true` bo'ladi. */
  async list(deviceId: string | undefined, scope: FilialScope) {
    const rows = await this.dataSource.query(`${SELECT} WHERE filial_id = ANY($1::int[]) ORDER BY id`, [scope.ids]);
    return rows.map((row: Parameters<ExamTabletsService['publicRow']>[0]) => this.publicRow(row, deviceId));
  }

  /**
   * Qurilma "men shu planshetdaman" deydi. Planshetni boshqa qurilma ishlatayotgan bo'lsa (signal yangi) — 409.
   * Bir xil qurilma qayta chaqirsa, signal yangilanadi.
   */
  async ping(id: number, dto: PingTabletDto) {
    const claimed = returnedRows(await this.dataSource.query(
      `UPDATE exam_tablets SET device_id = $2, last_seen = now()
       WHERE id = $1
         AND (device_id IS NULL OR device_id = $2 OR last_seen IS NULL
              OR last_seen <= now() - make_interval(secs => ${TABLET_ONLINE_SECONDS}))
       RETURNING id`,
      [id, dto.deviceId],
    ));
    if (!claimed.length) {
      const [exists] = await this.dataSource.query(`SELECT id FROM exam_tablets WHERE id = $1`, [id]);
      if (!exists) throw new NotFoundException('Planşet topilmadi.');
      throw new ConflictException('Bu planşetni boşqa qurilma işlatmoqda.');
    }
    const [row] = await this.dataSource.query(`${SELECT} WHERE id = $1`, [id]);
    return this.publicRow(row, dto.deviceId);
  }

  /** Qurilma planshetdan chiqadi: bo'shaydi (biriktirilgan test bo'lsa, u saqlanadi). */
  async leave(id: number, dto: PingTabletDto) {
    await this.dataSource.query(
      `UPDATE exam_tablets SET device_id = NULL, last_seen = NULL WHERE id = $1 AND device_id = $2`,
      [id, dto.deviceId],
    );
    return { ok: true };
  }

  /** Testni tasodifiy bo'sh va yoniq planshetda boshlaydi (poyga holatidan himoyalangan). */
  async assign(dto: AssignTabletDto, scope: FilialScope) {
    if (dto.mode === 'cefr' && !dto.cefr) throw new BadRequestException('CEFR darajasi kiritilmagan.');
    return this.dataSource.transaction(async (manager) => {
      const [student] = await manager.query(`SELECT id, full_name AS "fullName", filial_id AS "filialId" FROM student_intakes WHERE id = $1 AND filial_id = ANY($2::int[])`, [dto.studentId, scope.ids]);
      if (!student) throw new NotFoundException('Öquvçi topilmadi.');
      const [already] = await manager.query(`SELECT id FROM exam_tablets WHERE student_id = $1`, [dto.studentId]);
      if (already) throw new ConflictException('Bu öquvçi allaqaçon planşetda test topşiryapti.');
      const free = await manager.query(
        `SELECT id FROM exam_tablets
         WHERE student_id IS NULL AND filial_id = $1 AND kind = 'qabul' AND last_seen > now() - make_interval(secs => ${TABLET_ONLINE_SECONDS})
         ORDER BY random() LIMIT 1 FOR UPDATE SKIP LOCKED`,
        [student.filialId],
      );
      if (!free[0]) {
        throw new ConflictException('Qabul planşeti böş emas. Planşet sahifasi oçiq va kutiş rejimida ekanini tekşiring.');
      }
      await manager.query(
        `UPDATE exam_tablets
         SET student_id = $2, student_name = $3, subject = $4, mode = $5, cefr = $6, phase = 'test', started_at = now()
         WHERE id = $1`,
        [free[0].id, student.id, student.fullName, dto.subject.trim(), dto.mode, dto.mode === 'cefr' ? dto.cefr : null],
      );
      return { tabletId: free[0].id as number };
    });
  }

  /** Yangi planshet qo'shadi (tanlangan filialga). Imtihon planshetlari faqat imtihon o'tadigan filialda bo'ladi. */
  async create(dto: CreateTabletDto, scope: FilialScope) {
    const filialId = writeFilial(scope);
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Planşet nomini kiriting.');
    if (dto.kind === 'imtihon') {
      const [filial] = await this.dataSource.query(`SELECT hosts_exams AS "hostsExams" FROM filials WHERE id = $1`, [filialId]);
      if (!filial?.hostsExams) throw new BadRequestException('Imtihon planşetlari faqat imtihon öтadigan filialda bölişi mumkin.');
    }
    const [dup] = await this.dataSource.query(`SELECT 1 FROM exam_tablets WHERE filial_id = $1 AND lower(name) = lower($2)`, [filialId, name]);
    if (dup) throw new ConflictException('Bu nomli planşet bu filialda bor.');
    const [row] = await this.dataSource.query(`INSERT INTO exam_tablets (name, kind, filial_id) VALUES ($1, $2, $3) RETURNING id`, [name, dto.kind, filialId]);
    const [created] = await this.dataSource.query(`${SELECT} WHERE id = $1`, [row.id]);
    return this.publicRow(created);
  }

  async rename(id: number, dto: RenameTabletDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Planşet nomini kiriting.');
    const [current] = await this.dataSource.query(`SELECT filial_id AS "filialId" FROM exam_tablets WHERE id = $1`, [id]);
    if (!current) throw new NotFoundException('Planşet topilmadi.');
    const [dup] = await this.dataSource.query(`SELECT 1 FROM exam_tablets WHERE filial_id = $1 AND lower(name) = lower($2) AND id <> $3`, [current.filialId, name, id]);
    if (dup) throw new ConflictException('Bu nomli planşet bu filialda bor.');
    await this.dataSource.query(`UPDATE exam_tablets SET name = $2 WHERE id = $1`, [id, name]);
    const [row] = await this.dataSource.query(`${SELECT} WHERE id = $1`, [id]);
    return this.publicRow(row);
  }

  /** Planshetni ro'yxatdan o'chiradi (testda yoki yoniq bo'lsa — yo'q). */
  async remove(id: number) {
    const [row] = await this.dataSource.query(`${SELECT} WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Planşet topilmadi.');
    if (row.assignment) throw new ConflictException('Planşetda test ketyapti. Avval uni böşating.');
    if (row.online) throw new ConflictException('Planşet hozir yoniq. Avval planşet sahifasini yoping.');
    await this.dataSource.query(`UPDATE exam_sittings SET tablet_id = NULL WHERE tablet_id = $1`, [id]);
    await this.dataSource.query(`DELETE FROM exam_tablets WHERE id = $1`, [id]);
    return { ok: true };
  }

  /** Bosqich faqat oldinga: test → psych → done. */
  async setPhase(id: number, dto: TabletPhaseDto) {
    const order = { test: 0, psych: 1, done: 2 } as const;
    const [row] = await this.dataSource.query(`SELECT phase, student_id FROM exam_tablets WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Planşet topilmadi.');
    if (!row.student_id) throw new BadRequestException('Planşetga test biriktirilmagan.');
    if (order[dto.phase as keyof typeof order] <= order[row.phase as keyof typeof order]) {
      throw new BadRequestException('Bosqiç orqaga qaytmaydi.');
    }
    await this.dataSource.query(`UPDATE exam_tablets SET phase = $2 WHERE id = $1`, [id, dto.phase]);
    const [updated] = await this.dataSource.query(`${SELECT} WHERE id = $1`, [id]);
    return this.publicRow(updated);
  }

  /** Biriktirilgan testni olib tashlaydi (planshet bo'shaydi). */
  async release(id: number) {
    // O'quvchi kirgan-u hali boshlamagan bo'lsa, u imtihon navbatiga qaytadi (planshetga bog'liqligi olib tashlanadi).
    await this.dataSource.query(
      `UPDATE exam_sittings SET tablet_id = NULL
       WHERE status = 'waiting' AND id = (SELECT sitting_id FROM exam_tablets WHERE id = $1)`,
      [id],
    );
    const rows = returnedRows(await this.dataSource.query(
      `UPDATE exam_tablets
       SET student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL, started_at = NULL, sitting_id = NULL
       WHERE id = $1 RETURNING id`,
      [id],
    ));
    if (!rows.length) throw new NotFoundException('Planşet topilmadi.');
    return { ok: true };
  }
}
