import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { RetentionService } from '../kpi/retention.service.js';
import { combineRetention, type RetentionSummary } from './daily-control.js';

type Funnel = { leads: number; came: number; paid: number };

/** Yoshulli bosh ekrani: bugungi va shu oygi sotuv, saqlab qolish va guruhlar holati (tanlangan filial bo'yicha). */
@Injectable()
export class DailyControlService {
  private readonly logger = new Logger(DailyControlService.name);

  constructor(private readonly dataSource: DataSource, private readonly retention: RetentionService) {}

  async overview(scope: FilialScope) {
    const [sales, groups, retention] = await Promise.all([this.sales(scope), this.groups(scope), this.retentionSummary(scope)]);
    return { sales, groups, retention };
  }

  /** Lid filiali: ro'yxatdan o'tgan bo'lsa o'quvchi filiali, bo'lmasa uchrashuv belgilangan filial. Filialsiz lid faqat "Barcha filiallar"da sanaladi. */
  private async sales(scope: FilialScope): Promise<{ today: Funnel; month: Funnel; pool: number; due: number; missed: number; noAnswer: number }> {
    const [row] = await this.dataSource.query(
      `WITH b AS (SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date AS today, date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent')::date AS month_start),
       lead AS (
         SELECT l.status, l.assignee_id, l.student_id, l.callback_at,
                (l.created_at AT TIME ZONE 'Asia/Tashkent')::date AS created_day,
                CASE WHEN l.student_id IS NOT NULL THEN (coalesce(l.matched_at, l.visited_at, l.updated_at) AT TIME ZONE 'Asia/Tashkent')::date END AS came_day,
                (SELECT min(p.paid_at) FROM payments p WHERE p.student_id = l.student_id) AS paid_day,
                coalesce(si.filial_id, l.visit_filial_id) AS fid
           FROM sales_leads l LEFT JOIN student_intakes si ON si.id = l.student_id)
       SELECT count(*) FILTER (WHERE created_day = b.today)::int AS "leadsToday",
              count(*) FILTER (WHERE came_day = b.today)::int AS "cameToday",
              count(*) FILTER (WHERE paid_day = b.today)::int AS "paidToday",
              count(*) FILTER (WHERE created_day >= b.month_start)::int AS "leadsMonth",
              count(*) FILTER (WHERE came_day >= b.month_start)::int AS "cameMonth",
              count(*) FILTER (WHERE paid_day >= b.month_start)::int AS "paidMonth",
              count(*) FILTER (WHERE assignee_id IS NULL AND student_id IS NULL AND status NOT IN ('rejected', 'enrolled'))::int AS pool,
              count(*) FILTER (WHERE status IN ('callback', 'no_answer', 'interested', 'missed') AND callback_at < (b.today + 1)::timestamp AT TIME ZONE 'Asia/Tashkent')::int AS due,
              count(*) FILTER (WHERE status = 'missed')::int AS missed,
              count(*) FILTER (WHERE status = 'no_answer')::int AS "noAnswer"
         FROM lead, b
        WHERE $1::boolean OR lead.fid = ANY($2::int[])`,
      [scope.all, scope.ids]);
    return {
      today: { leads: row.leadsToday, came: row.cameToday, paid: row.paidToday },
      month: { leads: row.leadsMonth, came: row.cameMonth, paid: row.paidMonth },
      pool: row.pool,
      due: row.due,
      missed: row.missed,
      noAnswer: row.noAnswer,
    };
  }

  /** Faol guruhlar (bandlik bilan) va kutilayotgan (o'quvchi yig'ilayotgan, hali ochilmagan) guruhlar. */
  private async groups(scope: FilialScope) {
    const [row] = await this.dataSource.query(
      `SELECT count(*) FILTER (WHERE g.is_active)::int AS active,
              coalesce(sum(g.capacity) FILTER (WHERE g.is_active), 0)::int AS seats,
              coalesce(sum(m.n) FILTER (WHERE g.is_active), 0)::int AS filled,
              count(*) FILTER (WHERE NOT g.is_active AND g.ended_at IS NULL AND g.activated_at IS NULL)::int AS waiting,
              coalesce(sum(m.n) FILTER (WHERE NOT g.is_active AND g.ended_at IS NULL AND g.activated_at IS NULL), 0)::int AS "waitingStudents"
         FROM groups g
         LEFT JOIN LATERAL (SELECT count(*)::int AS n FROM group_members gm WHERE gm.group_id = g.id) m ON true
        WHERE g.filial_id = ANY($1::int[])`,
      [scope.ids]);
    return row as { active: number; seats: number; filled: number; waiting: number; waitingStudents: number };
  }

  /** Shu oy saqlab qolish: tanlangan filiallardagi hamma menejer natijasi jamlanadi. Hisoblab bo'lmasa — null (bosh ekran baribir ochiladi). */
  private async retentionSummary(scope: FilialScope): Promise<RetentionSummary | null> {
    try {
      const view = await this.retention.view({ sub: 0, role: 'superadmin' }, scope, undefined, undefined);
      return combineRetention(view.managers, view.threshold);
    } catch (error) {
      this.logger.warn(`Saqlab qolish hisoblanmadi: ${error instanceof Error ? error.message : String(error)}`);
      return null;
    }
  }
}
