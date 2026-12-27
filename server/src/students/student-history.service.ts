import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { sortHistory, summarizeHistory, type HistoryEvent } from './student-history.js';

const SALE_RESULT: Record<string, string> = {
  no_answer: 'Javob bermadi', callback: 'Keyinroq qöng‘iroq', interested: 'Qiziqdi', visit_planned: 'Uçrashuv belgilandi',
  rejected: 'Rad etdi', note: 'Izoh', released: 'Umumiy bazaga qaytdi', visited: 'Markazga keldi',
};
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : '');

/** O'quvchining to'liq tarixi: hamma bo'limlardagi yozuvlar bitta ro'yxatda (filial tekshiruvi controller guard'ida). */
@Injectable()
export class StudentHistoryService {
  constructor(private readonly db: DataSource) {}

  async history(intakeId: string) {
    const [student] = await this.db.query(
      `SELECT i.id, i.full_name AS "fullName", i.status, i.created_at AS "createdAt", u.full_name AS "registeredBy",
              i.deal_note AS "dealNote", i.deal_at AS "dealAt", du.full_name AS "dealBy", f.name AS "filialName"
         FROM student_intakes i LEFT JOIN users u ON u.id = i.registered_by LEFT JOIN users du ON du.id = i.deal_by
         LEFT JOIN filials f ON f.id = i.filial_id WHERE i.id = $1`, [intakeId]);
    if (!student) throw new NotFoundException('Öquvçi topilmadi.');
    const q = (sql: string) => this.db.query(sql, [intakeId]);
    const [sales, joins, departures, transfers, journal, makeups, tests, exams, payments] = await Promise.all([
      q(`SELECT c.at, c.result, c.note, u.full_name AS by FROM sales_calls c JOIN sales_leads l ON l.id = c.lead_id
          LEFT JOIN users u ON u.id = c.user_id WHERE l.student_id = $1`),
      q(`SELECT m.joined_at AS at, g.name FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.student_id = $1`),
      q(`SELECT d.created_at AS at, g.name, d.note, u.full_name AS by,
                ARRAY(SELECT COALESCE(r.label, k) FROM unnest(CASE WHEN cardinality(d.reasons) > 0 THEN d.reasons ELSE ARRAY[d.reason] END) k
                      LEFT JOIN departure_reasons r ON r.key = k) AS reasons
           FROM group_departures d JOIN groups g ON g.id = d.group_id LEFT JOIN users u ON u.id = d.removed_by WHERE d.student_id = $1`),
      q(`SELECT t.created_at AS at, t.status, t.note, ff.name AS "from", tf.name AS "to", u.full_name AS by FROM student_transfers t
           JOIN filials ff ON ff.id = t.from_filial_id JOIN filials tf ON tf.id = t.to_filial_id LEFT JOIN users u ON u.id = t.requested_by WHERE t.student_id = $1`),
      q(`SELECT (l.lesson_date + coalesce((SELECT min((s->>'start_time')::time) FROM jsonb_array_elements(g.schedule) s
                   WHERE (s->>'day_of_week')::int = extract(isodow FROM l.lesson_date)::int), time '00:00')) AT TIME ZONE 'Asia/Tashkent' AS at,
                e.attendance, e.note, e.contact_note AS "contactNote", cu.full_name AS "contactBy", g.name AS "groupName"
           FROM lesson_journal_entries e JOIN school_students ss ON ss.id = e.student_id JOIN lesson_plans l ON l.id = e.lesson_id
           JOIN school_groups g ON g.id = l.group_id LEFT JOIN users cu ON cu.id = e.contact_by
          WHERE ss.intake_id = $1 AND e.attendance IN ('absent', 'late')`),
      q(`SELECT m.created_at AS at, m.status, m.kind, m.topic, m.note, m.completed_at AS "completedAt", u.full_name AS by, l.lesson_date::text AS "lessonDate"
           FROM makeup_lessons m JOIN school_students ss ON ss.id = m.student_id LEFT JOIN users u ON u.id = m.support_teacher_id
           LEFT JOIN lesson_plans l ON l.id = m.lesson_id WHERE ss.intake_id = $1`),
      q(`SELECT a.created_at AS at, a.percent, a.passed, a.fault, t.level, cu.title AS topic
           FROM topic_test_attempts a JOIN school_students ss ON ss.id = a.student_id JOIN topic_tests t ON t.id = a.test_id
           LEFT JOIN course_plan_units cu ON cu.id = t.unit_id WHERE ss.intake_id = $1`),
      q(`SELECT coalesce(s.submitted_at, s.started_at, e.exam_date::timestamptz) AS at, e.title, e.subject, s.status, s.score, s.max_score AS "maxScore"
           FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.student_id = $1`),
      q(`SELECT coalesce(p.paid_at::timestamptz, p.created_at) AS at, p.amount::float8 AS amount, p.method, g.name AS "groupName", u.full_name AS by
           FROM payments p LEFT JOIN groups g ON g.id = p.group_id LEFT JOIN users u ON u.id = p.created_by WHERE p.student_id = $1`),
    ]);

    const events: HistoryEvent[] = [
      { at: iso(student.createdAt), kind: 'registered', title: 'Markazda röyxatdan ötdi', detail: student.filialName, by: student.registeredBy },
      ...(student.dealAt ? [{ at: iso(student.dealAt), kind: 'deal' as const, title: 'Moliyaçi bilan suhbat', detail: student.dealNote || null, by: student.dealBy }] : []),
      ...sales.map((r: any) => ({ at: iso(r.at), kind: 'sale' as const, title: `Sotuv: ${SALE_RESULT[r.result] ?? r.result}`, detail: r.note || null, by: r.by })),
      ...joins.map((r: any) => ({ at: iso(r.at), kind: 'group_join' as const, title: `Guruhga qöşildi: ${r.name}`, detail: null, by: null })),
      ...departures.map((r: any) => ({ at: iso(r.at), kind: 'departure' as const, title: `Guruhdan ketdi: ${r.name}`, detail: [r.reasons?.join(', '), r.note].filter(Boolean).join(' — ') || null, by: r.by })),
      ...transfers.map((r: any) => ({ at: iso(r.at), kind: 'transfer' as const, title: `Filialga köçiriş: ${r.from} → ${r.to}`, detail: r.note || null, by: r.by })),
      ...journal.map((r: any) => (r.attendance === 'absent'
        ? { at: iso(r.at), kind: 'absent' as const, title: `Kelmadi: ${r.groupName}`, detail: r.note || null, by: r.contactBy, contactNote: r.contactNote }
        : { at: iso(r.at), kind: 'late' as const, title: `Kech qoldi: ${r.groupName}`, detail: r.note || null, by: null })),
      ...makeups.map((r: any) => ({
        at: iso(r.at), kind: 'makeup' as const, makeupStatus: r.status,
        title: `${r.kind === 'retake' ? 'Qayta ötiş' : 'Support darsi'}${r.lessonDate ? ` (${r.lessonDate.split('-').reverse().join('.')} dars)` : ''}: ${{ open: 'kutilmoqda', assigned: 'biriktirildi', done: 'ötildi', cancelled: 'bekor' }[r.status as string] ?? r.status}`,
        detail: [r.topic, r.note].filter(Boolean).join(' — ') || null, by: r.by,
      })),
      ...tests.map((r: any) => ({ at: iso(r.at), kind: 'topic_test' as const, passed: r.passed, title: `Mavzu testi (${r.level}-daraja): ${Math.round(Number(r.percent))}%`, detail: r.topic ?? null, by: null })),
      ...exams.map((r: any) => ({
        at: iso(r.at), kind: 'exam' as const, passed: null,
        title: `Imtihon: ${r.title || r.subject}`, detail: r.status === 'absent' ? 'Kelmadi' : r.maxScore ? `${r.score ?? 0} / ${r.maxScore} ball` : r.status, by: null,
      })),
      ...payments.map((r: any) => ({ at: iso(r.at), kind: 'payment' as const, amount: Number(r.amount), title: `Tölov: ${Math.round(Number(r.amount)).toLocaleString('ru-RU')} söm`, detail: r.groupName, by: r.by })),
    ].filter((e) => e.at);

    return { student: { id: student.id, fullName: student.fullName, status: student.status, filialName: student.filialName }, summary: summarizeHistory(events), events: sortHistory(events) };
  }
}
