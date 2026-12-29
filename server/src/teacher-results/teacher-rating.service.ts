import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { GRADE_LABEL, MIN_ATTEMPTS, GROUP_RETAKE_BELOW, groupNeedsRetake, pickTeacherOfPeriod, rankTeachers, type RatingRow } from './teacher-rating-logic.js';

/** Har (o'quvchi, test) uchun faqat birinchi urinish. */
const FIRST_ATTEMPTS = `
  SELECT DISTINCT ON (a.student_id, a.test_id) a.student_id, a.test_id, a.group_id, a.percent::float8 AS percent, a.created_at
    FROM topic_test_attempts a ORDER BY a.student_id, a.test_id, a.created_at, a.id`;

function bounds(period: string): { from: string; to: string; kind: 'month' | 'year' } {
  if (/^\d{4}-\d{2}$/.test(period)) {
    const [y, m] = period.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${period}-01`, to: `${period}-${String(last).padStart(2, '0')}`, kind: 'month' };
  }
  if (/^\d{4}$/.test(period)) return { from: `${period}-01-01`, to: `${period}-12-31`, kind: 'year' };
  throw new BadRequestException('Davr notöğri: oy (2026-12) yoki yil (2026) bölişi kerak.');
}

@Injectable()
export class TeacherRatingService {
  constructor(private readonly dataSource: DataSource) {}

  async rating(period: string, scope: FilialScope) {
    const { from, to, kind } = bounds(period);
    const rows: RatingRow[] = (await this.dataSource.query(
      `WITH fp AS (
         SELECT f.percent, tc.user_id AS tid FROM (${FIRST_ATTEMPTS}) f
           JOIN school_groups sg ON sg.id = f.group_id JOIN teachers tc ON tc.id = sg.teacher_id
          WHERE (f.created_at AT TIME ZONE 'Asia/Tashkent')::date BETWEEN $1::date AND $2::date AND sg.filial_id = ANY($3::int[])),
       tg AS (
         SELECT g.teacher_user_id AS tid, count(DISTINCT g.id)::int AS groups, count(DISTINCT m.student_id)::int AS students
           FROM groups g LEFT JOIN group_members m ON m.group_id = g.id
          WHERE g.is_active AND g.ended_at IS NULL AND g.teacher_user_id IS NOT NULL AND g.filial_id = ANY($3::int[]) GROUP BY 1),
       ag AS (SELECT tid, avg(percent)::float8 AS avg, count(*)::int AS n FROM fp GROUP BY 1)
       SELECT u.id AS "teacherId", u.full_name AS "fullName", f.name AS "filialName",
              COALESCE(tg.groups, 0) AS groups, COALESCE(tg.students, 0) AS students,
              CASE WHEN ag.avg IS NULL THEN NULL ELSE round(ag.avg::numeric, 1)::float8 END AS "firstAvg", COALESCE(ag.n, 0) AS attempts
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id
         LEFT JOIN tg ON tg.tid = u.id LEFT JOIN ag ON ag.tid = u.id
        WHERE u.is_active AND u.role = 'teacher' AND (tg.tid IS NOT NULL OR ag.tid IS NOT NULL OR u.filial_id = ANY($3::int[]))`,
      [from, to, scope.ids],
    )) as RatingRow[];
    const ranked = rankTeachers(rows);
    return {
      period, kind, from, to, minAttempts: MIN_ATTEMPTS, gradeLabels: GRADE_LABEL,
      best: pickTeacherOfPeriod(ranked), teachers: ranked,
    };
  }

  /** 1-urinish o'rtachasi 80% dan past bo'lgan guruh mavzulari: guruh bilan qayta o'tiladi. Teacher faqat o'zinikini ko'radi. */
  async groupRetakes(actor: { sub: number; role: string }, scope: FilialScope, days = 60) {
    const own = actor.role === 'teacher';
    const rows = await this.dataSource.query(
      `SELECT sg.id AS "groupId", sg.name AS "groupName", u.full_name AS "teacherName", t.id AS "testId", t.level,
              cu.title AS "topic", count(*)::int AS attempts,
              (SELECT count(*)::int FROM school_students s WHERE s.group_id = sg.id AND s.is_active) AS members,
              round(avg(f.percent)::numeric, 1)::float8 AS avg, max(f.created_at) AS "lastAt"
         FROM (${FIRST_ATTEMPTS}) f
         JOIN school_groups sg ON sg.id = f.group_id JOIN topic_tests t ON t.id = f.test_id
         LEFT JOIN groups g ON g.id = sg.admin_group_id
         LEFT JOIN teachers tc ON tc.id = sg.teacher_id LEFT JOIN users u ON u.id = tc.user_id
         LEFT JOIN course_plan_units cu ON cu.id = t.unit_id
        WHERE (g.id IS NULL OR (g.is_active AND g.ended_at IS NULL)) AND sg.filial_id = ANY($1::int[])
          AND f.created_at >= now() - ($2::int * interval '1 day') AND ($3::int IS NULL OR tc.user_id = $3::int)
        GROUP BY sg.id, sg.name, u.full_name, t.id, t.level, cu.title
        ORDER BY avg, max(f.created_at) DESC`,
      [scope.ids, days, own ? actor.sub : null],
    );
    return {
      threshold: GROUP_RETAKE_BELOW,
      items: (rows as Array<{ avg: number }>).filter((r) => groupNeedsRetake(r.avg)),
    };
  }
}
