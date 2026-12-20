import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ko'p filial va ko'p yozuv uchun: tez-tez JOIN/WHERE qilinadigan, lekin indekssiz qolgan tashqi kalitlar.
 * `IF NOT EXISTS`: ikki marta ishlasa ham zarar yo'q.
 */
const INDEXES: [string, string, string][] = [
  ['IDX_payments_group', 'payments', 'group_id'],
  ['IDX_exam_events_group', 'exam_events', 'group_id'],
  ['IDX_groups_teacher_user', 'groups', 'teacher_user_id'],
  ['IDX_groups_room', 'groups', 'room_id'],
  ['IDX_student_intakes_registered_by', 'student_intakes', 'registered_by'],
  ['IDX_student_intakes_deal_by', 'student_intakes', 'deal_by'],
  ['IDX_exam_tablets_sitting', 'exam_tablets', 'sitting_id'],
];

export class FkIndexes1805200000000 implements MigrationInterface {
  name = 'FkIndexes1805200000000';

  public async up(q: QueryRunner): Promise<void> {
    for (const [name, table, column] of INDEXES) {
      await q.query(`CREATE INDEX IF NOT EXISTS "${name}" ON "${table}" ("${column}")`);
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const [name] of INDEXES) await q.query(`DROP INDEX IF EXISTS "${name}"`);
  }
}
