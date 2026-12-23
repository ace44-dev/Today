import { MigrationInterface, QueryRunner } from 'typeorm';

/** Xodimning smena vaqtini alohida o'zgartirish (uzaytirish/qisqartirish): smena o'zi o'zgarmaydi, faqat shu xodim uchun. */
export class HrShiftOverride1808660000000 implements MigrationInterface {
  name = 'HrShiftOverride1808660000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS shift_start_override time, ADD COLUMN IF NOT EXISTS shift_end_override time`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE employees DROP COLUMN IF EXISTS shift_end_override, DROP COLUMN IF EXISTS shift_start_override`);
  }
}
