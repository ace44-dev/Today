import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { tashkentClock } from '../hr/hr-attendance-logic.js';
import { FILLED_COUNT, GROUP_KPI_SINCE, STUDENT_TENURE_SINCE, attendanceRate, groupAwards, tenureMilestones } from './kpi-staff-logic.js';
import { awardKpi } from './kpi-rules.js';

const SWEEP_MS = 60 * 60 * 1000;

/** Oldingi oy `YYYY-MM`. */
function previousMonth(date: string): string {
  const [y, m] = date.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/**
 * HR va bosh menejer KPI'lari: har soat tekshiradi (staj, umumiy davomat, guruh to'ldirish va faollashtirish).
 * Har ish uchun bir marta yoziladi (awardKpi: rule_key + ref bo'yicha noyob); qoida o'chiq bo'lsa hech narsa yozilmaydi.
 */
@Injectable()
export class KpiStaffService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KpiStaffService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
    const run = () => void this.sweep().catch((error) => this.logger.warn(`Xodim KPI'lari: ${error instanceof Error ? error.message : error}`));
    this.timer = setInterval(run, SWEEP_MS);
    this.timer.unref();
    run();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async sweep(now = new Date()) {
    const today = tashkentClock(now).date;
    return { tenure: await this.tenure(today), students: await this.studentTenure(today), attendance: await this.attendance(today), groups: await this.groups() };
  }

  /** HR qabul qilgan xodim 3 / 6 / 12 oy ishlasa — o'sha HR ga. Ketgan xodimga yozilmaydi. */
  async tenure(today: string): Promise<number> {
    // Staj KPI'lari o'chiq bo'lsa so'rov ham yurmaydi.
    const [{ n: enabled }] = await this.dataSource.query(`SELECT count(*)::int AS n FROM kpi_rules WHERE key LIKE 'hr_tenure_%' AND active AND amount > 0`);
    if (!enabled) return 0;
    const rows: Array<{ id: number; hireDate: string; hrId: number }> = await this.dataSource.query(
      // Staj HR qabul qilgan kundan (sinov davri yopilgan sana) hisoblanadi: eski xodim qayta qabul qilinsa, eski staj sanalmaydi.
      `SELECT e.id, to_char(pr.ended_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS "hireDate", pr.decided_by AS "hrId"
         FROM employees e
         JOIN hr_probations pr ON pr.employee_id = e.id AND pr.status = 'hired' AND pr.decided_by IS NOT NULL AND pr.ended_at IS NOT NULL
        WHERE e.status IN ('active', 'leave')`);
    let n = 0;
    for (const row of rows) {
      for (const m of tenureMilestones(row.hireDate, today)) {
        await awardKpi(this.dataSource, { userId: row.hrId, ruleKey: `hr_tenure_${m}`, refType: 'employee', refId: `${row.id}:${m}`, label: `Xodim #${row.id}: ${m === '12m' ? '1 yil' : m.replace('m', ' oy')} işladi` });
        n += 1;
      }
    }
    return n;
  }

  /**
   * Menejer o'zi ro'yxatdan o'tkazgan o'quvchi birinchi guruhga qo'shilgan kundan 3 / 6 / 12 oy o'tib hali faol guruhda o'qisa — o'sha menejerga.
   * Funksiya boshlanishidan oldin qo'shilganlar (eski import) sanalmaydi.
   */
  async studentTenure(today: string): Promise<number> {
    const [{ n: enabled }] = await this.dataSource.query(`SELECT count(*)::int AS n FROM kpi_rules WHERE key LIKE 'mgr_student_%' AND active AND amount > 0`);
    if (!enabled) return 0;
    const rows: Array<{ id: string; name: string; since: string; managerId: number }> = await this.dataSource.query(
      `SELECT s.id, s.full_name AS name, s.registered_by AS "managerId",
              to_char(min(m.joined_at) AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD') AS since
         FROM student_intakes s
         JOIN group_members m ON m.student_id = s.id
        WHERE s.registered_by IS NOT NULL
          AND EXISTS (SELECT 1 FROM group_members cm JOIN groups g ON g.id = cm.group_id
                       WHERE cm.student_id = s.id AND g.is_active AND g.ended_at IS NULL)
        GROUP BY s.id
       HAVING min(m.joined_at) >= $1::timestamptz`, [STUDENT_TENURE_SINCE]);
    let n = 0;
    for (const row of rows) {
      for (const m of tenureMilestones(row.since, today)) {
        await awardKpi(this.dataSource, { userId: row.managerId, ruleKey: `mgr_student_${m}`, refType: 'student', refId: `${row.id}:${m}`, label: `${row.name}: ${m === '12m' ? '1 yil' : m.replace('m', ' oy')} öqidi` });
        n += 1;
      }
    }
    return n;
  }

  /** O'tgan oy umumiy xodim davomati chegaradan kam bo'lmasa, har faol HR ga (oylik hisoblangan bo'lsa). */
  async attendance(today: string): Promise<number | null> {
    const month = previousMonth(today.slice(0, 7));
    const [rule] = await this.dataSource.query(`SELECT min_percent AS "min" FROM kpi_rules WHERE key = 'hr_staff_attendance' AND active AND amount > 0`);
    if (!rule) return null;
    const rows: Array<{ planned: number; present: number; paidLeave: number }> = await this.dataSource.query(
      `SELECT planned_days AS planned, present_days AS present, paid_leave_days AS "paidLeave" FROM hr_payroll WHERE month = $1`, [month]);
    const rate = attendanceRate(rows.map((r) => ({ planned: Number(r.planned), present: Number(r.present), paidLeave: Number(r.paidLeave) })));
    if (rate === null || rate < Number(rule.min)) return rate;
    // O'sha oyda ishlagan (shu oy oyligi hisoblangan) HR'larga; keyin kelgan HR'ga o'tgan oy uchun yozilmaydi.
    const hrs: Array<{ id: number }> = await this.dataSource.query(
      `SELECT DISTINCT u.id FROM users u JOIN employees e ON e.user_id = u.id JOIN hr_payroll p ON p.employee_id = e.id AND p.month = $1
        WHERE u.role = 'hr' AND u.is_active`, [month]);
    for (const hr of hrs) {
      await awardKpi(this.dataSource, { userId: hr.id, ruleKey: 'hr_staff_attendance', refType: 'attendance', refId: `${hr.id}:${month}`, label: `${month.slice(5)}.${month.slice(0, 4)}: umumiy xodim davomati ${rate}%` });
    }
    return rate;
  }

  /**
   * Guruh 20 ga yetgan vaqt (a'zo qo'shilganda yoziladi; bu yerda zaxira sifatida ham) va to'ldirish KPI'lari.
   * KPI faqat shu voqea paytida bosh menejer bo'lganlarga (keyin kelgan bosh menejerga eski guruhlar uchun yozilmaydi).
   */
  async groups(): Promise<number> {
    await this.dataSource.query(
      `UPDATE groups g SET filled_at = now()
        WHERE g.is_active AND g.ended_at IS NULL AND g.filled_at IS NULL AND g.activated_at >= $1::timestamptz
          AND (SELECT count(*) FROM group_members m WHERE m.group_id = g.id) >= $2`, [GROUP_KPI_SINCE, FILLED_COUNT]);
    const rows: Array<{ id: number; name: string; filialId: number | null; activatedAt: Date | null; wasPending: boolean; filledAt: Date }> = await this.dataSource.query(
      `SELECT g.id, g.name, g.filial_id AS "filialId", g.activated_at AS "activatedAt", g.was_pending AS "wasPending", g.filled_at AS "filledAt"
         FROM groups g WHERE g.filled_at IS NOT NULL AND g.activated_at >= $1::timestamptz`, [GROUP_KPI_SINCE]);
    if (!rows.length) return 0;
    const [{ active }] = await this.dataSource.query(`SELECT count(*)::int AS active FROM kpi_rules WHERE key IN ('hm_group_filled', 'hm_group_fast_fill') AND active AND amount > 0`);
    if (!active) return 0;
    const heads: Array<{ id: number; filialId: number | null; createdAt: Date }> = await this.dataSource.query(
      `SELECT id, filial_id AS "filialId", created_at AS "createdAt" FROM users WHERE role = 'head_manager' AND is_active`);
    let n = 0;
    for (const g of rows) {
      const at = new Date(g.filledAt);
      const a = groupAwards({ filledAt: at, activatedAt: g.activatedAt ? new Date(g.activatedAt) : null, wasPending: g.wasPending });
      const keys = [a.filled && 'hm_group_filled', a.fastFill && 'hm_group_fast_fill'].filter((k): k is string => !!k);
      for (const head of heads.filter((h) => (h.filialId === null || h.filialId === g.filialId) && new Date(h.createdAt) <= at)) {
        for (const key of keys) {
          await awardKpi(this.dataSource, { userId: head.id, ruleKey: key, refType: 'group', refId: `${head.id}:${g.id}`, label: `«${g.name}» guruhi` });
          n += 1;
        }
      }
    }
    return n;
  }
}
