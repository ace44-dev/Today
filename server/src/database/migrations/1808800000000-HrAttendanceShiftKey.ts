import { MigrationInterface, QueryRunner } from 'typeorm';

/** Bir kunda ikki smena: davomat yozuvi smena bo'yicha ajratiladi (xodim, kun, smena). */
export class HrAttendanceShiftKey1808800000000 implements MigrationInterface {
  name = 'HrAttendanceShiftKey1808800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS shift_id int`);
    await queryRunner.query(`ALTER TABLE hr_attendance ADD COLUMN IF NOT EXISTS shift_key int GENERATED ALWAYS AS (COALESCE(shift_id, 0)) STORED`);
    await queryRunner.query(`ALTER TABLE hr_attendance DROP CONSTRAINT IF EXISTS hr_attendance_employee_id_work_date_key`);
    await queryRunner.query(`DROP INDEX IF EXISTS hr_attendance_employee_id_work_date_key`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_attendance_emp_date_shift_uq ON hr_attendance (employee_id, work_date, shift_key)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS hr_attendance_emp_date_shift_uq`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS hr_attendance_employee_id_work_date_key ON hr_attendance (employee_id, work_date)`);
    await queryRunner.query(`ALTER TABLE hr_attendance DROP COLUMN IF EXISTS shift_key, DROP COLUMN IF EXISTS shift_id`);
  }
}
