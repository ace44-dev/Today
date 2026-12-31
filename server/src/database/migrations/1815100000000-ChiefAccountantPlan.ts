import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Bosh moliyachi plan KPI qoidasi: moliyachilar plan foizining o'rtachasiga qarab beriladi. Summani Yoshulli KPI sahifasida qo'yadi (0 — berilmaydi). */
export class ChiefAccountantPlan1815100000000 implements MigrationInterface {
  name = 'ChiefAccountantPlan1815100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO kpi_rules (key, role, label, hint, amount, active, sort, kind, grace_days, min_percent)
      VALUES ('chief_accountant_plan', 'chief_accountant', 'Moliyachilar planining o‘rtachasi',
              'Hamma moliyachilar oylik plan foizining o‘rtachasi (masalan 90 % va 75 % → 82,5 %). Chegaradan boshlab belgilangan summa 0 dan to‘liqgacha beriladi.',
              0, true, (SELECT COALESCE(MAX(sort), 0) + 1 FROM kpi_rules), 'plan', 10, 0)
      ON CONFLICT (key) DO NOTHING;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM kpi_entries WHERE rule_key = 'chief_accountant_plan';
      DELETE FROM kpi_rules WHERE key = 'chief_accountant_plan';
    `);
  }
}
