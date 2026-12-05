import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { CreateGroupDto, UpdateGroupDto } from './dto/group.dto.js';

const SELECT = `
  SELECT g.id, g.name, g.subject, g.level, g.capacity, g.monthly_fee::float8 AS "monthlyFee",
         g.room_id AS "roomId", r.name AS "roomName",
         g.is_active AS "isActive", g.created_at AS "createdAt",
         (SELECT COUNT(*)::int FROM group_members m WHERE m.group_id = g.id) AS "memberCount"
  FROM groups g
  LEFT JOIN rooms r ON r.id = g.room_id`;

@Injectable()
export class GroupsService {
  constructor(private readonly dataSource: DataSource) {}

  list(
    filters: {
      q?: string;
      subject?: string;
      level?: number;
      active?: boolean;
      paging?: PageParams | null;
    } = {},
  ) {
    const where = new WhereBuilder()
      .add((p) => `g.subject = ${p}`, filters.subject)
      .add((p) => `g.level = ${p}::int`, filters.level)
      .add((p) => `g.is_active = ${p}::boolean`, filters.active)
      .add(
        (p) => `(lower(g.name) LIKE ${p} OR lower(g.subject) LIKE ${p} OR lower(r.name) LIKE ${p})`,
        likeTerm(filters.q),
      );
    return queryPaged(this.dataSource, {
      select: SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM groups g LEFT JOIN rooms r ON r.id = g.room_id',
      where,
      orderBy: 'g.is_active DESC, g.subject, g.level, g.name, g.id',
      paging: filters.paging ?? null,
    });
  }

  async findOne(id: number) {
    const rows = await this.dataSource.query(`${SELECT} WHERE g.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Guruh topilmadi.');

    const members = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", s.phone1, s.grade, s.status,
              m.joined_at AS "joinedAt"
       FROM group_members m
       JOIN student_intakes s ON s.id = m.student_id
       WHERE m.group_id = $1
       ORDER BY s.full_name`,
      [id],
    );
    return { ...rows[0], members };
  }

  async create(dto: CreateGroupDto) {
    const [setting] = await this.dataSource.query(
      `SELECT value FROM settings WHERE key = 'defaultGroupCapacity'`,
    );
    const defaultCapacity = Number(setting?.value);
    const rows = await this.dataSource.query(
      `INSERT INTO groups (name, subject, level, capacity, room_id, monthly_fee)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [
        dto.name.trim(),
        dto.subject.trim(),
        dto.level,
        dto.capacity ?? (defaultCapacity > 0 ? defaultCapacity : 15),
        dto.roomId ?? null,
        dto.monthlyFee ?? 0,
      ],
    );
    return this.findOne(rows[0].id);
  }

  async update(id: number, dto: UpdateGroupDto) {
    const current = await this.findOne(id);
    const capacity = dto.capacity ?? current.capacity;
    if (capacity < current.memberCount) {
      throw new BadRequestException(
        'Sig‘im guruhdagi o‘quvchilar sonidan kam bo‘lishi mumkin emas.',
      );
    }
    await this.dataSource.query(
      `UPDATE groups
       SET name = $2, subject = $3, level = $4, capacity = $5, is_active = $6,
           room_id = $7, monthly_fee = $8
       WHERE id = $1`,
      [
        id,
        dto.name?.trim() ?? current.name,
        dto.subject?.trim() ?? current.subject,
        dto.level ?? current.level,
        capacity,
        dto.isActive ?? current.isActive,
        dto.roomId === undefined ? current.roomId : dto.roomId,
        dto.monthlyFee ?? current.monthlyFee,
      ],
    );
    return this.findOne(id);
  }

  async addMember(groupId: number, studentId: string) {
    await this.dataSource.transaction(async (manager) => {
      // Guruh qatorini qulflab, bir vaqtda sig'imdan oshib ketishining oldini olamiz.
      const [group] = await manager.query(
        `SELECT id, capacity, is_active FROM groups WHERE id = $1 FOR UPDATE`,
        [groupId],
      );
      if (!group) throw new NotFoundException('Guruh topilmadi.');
      if (!group.is_active) {
        throw new BadRequestException('Guruh faol emas.');
      }

      const [student] = await manager.query(
        `SELECT id FROM student_intakes WHERE id = $1`,
        [studentId],
      );
      if (!student) throw new NotFoundException('O‘quvchi topilmadi.');

      const [{ count }] = await manager.query(
        `SELECT COUNT(*)::int AS count FROM group_members WHERE group_id = $1`,
        [groupId],
      );
      if (count >= group.capacity) {
        throw new BadRequestException('Guruhda bo‘sh joy qolmagan.');
      }

      await manager.query(
        `INSERT INTO group_members (group_id, student_id)
         VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [groupId, studentId],
      );
      await manager.query(
        `UPDATE student_intakes SET status = 'grouped' WHERE id = $1`,
        [studentId],
      );
    });
    return this.findOne(groupId);
  }

  async removeMember(groupId: number, studentId: string) {
    await this.dataSource.transaction(async (manager) => {
      const deleted = await manager.query(
        `DELETE FROM group_members WHERE group_id = $1 AND student_id = $2
         RETURNING student_id`,
        [groupId, studentId],
      );
      if (!returnedRows(deleted)[0]) throw new NotFoundException('O‘quvchi guruhda yo‘q.');

      // Boshqa guruhi qolmasa, holati natijaga qarab qaytariladi.
      await manager.query(
        `UPDATE student_intakes s
         SET status = CASE WHEN jsonb_array_length(s.test_results) > 0
                           THEN 'tested' ELSE 'waiting' END
         WHERE s.id = $1
           AND NOT EXISTS (SELECT 1 FROM group_members WHERE student_id = $1)`,
        [studentId],
      );
    });
    return this.findOne(groupId);
  }
}
