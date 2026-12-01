import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { returnedRows } from '../common/returned-rows.js';
import { CreateScheduleDto, UpdateScheduleDto } from './dto/schedule.dto.js';

const SELECT = `
  SELECT s.id, s.course_id AS "courseId", c.title AS "courseTitle",
         s.day_of_week AS "dayOfWeek",
         to_char(s.start_time, 'HH24:MI') AS "startTime",
         to_char(s.end_time, 'HH24:MI') AS "endTime",
         s.room
  FROM course_schedules s
  INNER JOIN courses c ON c.id = s.course_id`;

const ORDER = `ORDER BY s.day_of_week, s.start_time, s.id`;

@Injectable()
export class SchedulesService {
  constructor(private readonly dataSource: DataSource) {}

  /** Saytda ko'rsatiladi: faqat faol kurslar. */
  findPublic() {
    return this.dataSource.query(`${SELECT} WHERE c.is_active = true ${ORDER}`);
  }

  findAll() {
    return this.dataSource.query(`${SELECT} ${ORDER}`);
  }

  private async findOne(id: number) {
    const rows = await this.dataSource.query(`${SELECT} WHERE s.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Jadval yozuvi topilmadi.');
    return rows[0];
  }

  private assertTimes(start: string, end: string) {
    if (end <= start) {
      throw new BadRequestException(
        'Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak.',
      );
    }
  }

  private async assertCourse(courseId: number) {
    const rows = await this.dataSource.query(
      'SELECT 1 FROM courses WHERE id = $1',
      [courseId],
    );
    if (!rows[0]) throw new BadRequestException('Bunday kurs mavjud emas.');
  }

  async create(dto: CreateScheduleDto) {
    this.assertTimes(dto.startTime, dto.endTime);
    await this.assertCourse(dto.courseId);

    const rows = await this.dataSource.query(
      `INSERT INTO course_schedules (course_id, day_of_week, start_time, end_time, room)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [dto.courseId, dto.dayOfWeek, dto.startTime, dto.endTime, dto.room?.trim() || null],
    );
    return this.findOne(rows[0].id);
  }

  async update(id: number, dto: UpdateScheduleDto) {
    const current = await this.findOne(id);
    const next = {
      courseId: dto.courseId ?? current.courseId,
      dayOfWeek: dto.dayOfWeek ?? current.dayOfWeek,
      startTime: dto.startTime ?? current.startTime,
      endTime: dto.endTime ?? current.endTime,
      room: dto.room !== undefined ? dto.room.trim() || null : current.room,
    };
    this.assertTimes(next.startTime, next.endTime);
    if (dto.courseId !== undefined) await this.assertCourse(next.courseId);

    await this.dataSource.query(
      `UPDATE course_schedules
       SET course_id = $2, day_of_week = $3, start_time = $4, end_time = $5, room = $6
       WHERE id = $1`,
      [id, next.courseId, next.dayOfWeek, next.startTime, next.endTime, next.room],
    );
    return this.findOne(id);
  }

  async remove(id: number) {
    const result = returnedRows(await this.dataSource.query(
      'DELETE FROM course_schedules WHERE id = $1 RETURNING id',
      [id],
    ));
    if (!result[0]) throw new NotFoundException('Jadval yozuvi topilmadi.');
    return { message: 'Jadval yozuvi o‘chirildi.' };
  }
}
