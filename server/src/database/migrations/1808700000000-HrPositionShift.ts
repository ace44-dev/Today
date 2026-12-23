import { MigrationInterface, QueryRunner } from 'typeorm';

/** Lavozim (rol) uchun odatiy smena: shu lavozimdagi yangi xodim smenani o'zi oladi. */
export class HrPositionShift1808700000000 implements MigrationInterface {
  name = 'HrPositionShift1808700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_positions ADD COLUMN IF NOT EXISTS shift_id int REFERENCES hr_shifts(id) ON DELETE SET NULL`);
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION hr_employee_default_shift() RETURNS trigger AS $$
      BEGIN
        IF NEW.shift_id IS NULL AND NEW.position_id IS NOT NULL
           AND (TG_OP = 'INSERT' OR NEW.position_id IS DISTINCT FROM OLD.position_id) THEN
          SELECT p.shift_id INTO NEW.shift_id FROM hr_positions p
            JOIN hr_shifts s ON s.id = p.shift_id AND s.is_active WHERE p.id = NEW.position_id;
        END IF;
        RETURN NEW;
      END $$ LANGUAGE plpgsql`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS employees_default_shift ON employees`);
    await queryRunner.query(`CREATE TRIGGER employees_default_shift BEFORE INSERT OR UPDATE OF position_id ON employees FOR EACH ROW EXECUTE FUNCTION hr_employee_default_shift()`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS employees_default_shift ON employees`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS hr_employee_default_shift()`);
    await queryRunner.query(`ALTER TABLE hr_positions DROP COLUMN IF EXISTS shift_id`);
  }
}
