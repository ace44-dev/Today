import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tugatilgan guruh natijalari: menejer guruhni tugatadi, o'qituvchi muddat ichida har o'quvchining
 * sertifikat natijasini kiritadi yoki "topshirmadi" deb belgilaydi (menejer tasdiqlaydi).
 * Muddat o'tgach natijasi yo'q yoki minimal darajadan past o'quvchi uchun o'qituvchiga jarima yoziladi.
 */
export class GroupResults1810400000000 implements MigrationInterface {
  name = 'GroupResults1810400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE groups
        ADD COLUMN IF NOT EXISTS ended_at timestamptz,
        ADD COLUMN IF NOT EXISTS ended_by integer REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS result_deadline date
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS result_rules (
        subject varchar(120) PRIMARY KEY,
        deadline_days integer NOT NULL DEFAULT 30 CHECK (deadline_days BETWEEN 1 AND 365),
        min_type varchar(20),
        min_level varchar(20),
        fine_per_student integer NOT NULL DEFAULT 0 CHECK (fine_per_student >= 0),
        updated_by integer REFERENCES users(id) ON DELETE SET NULL,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS group_results (
        id serial PRIMARY KEY,
        group_id integer NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        student_id uuid NOT NULL,
        student_name varchar(200) NOT NULL,
        teacher_id integer REFERENCES users(id) ON DELETE SET NULL,
        status varchar(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'result', 'absent_pending', 'absent', 'fined')),
        result_id integer REFERENCES teacher_results(id) ON DELETE SET NULL,
        passed boolean,
        absent_reason text,
        absent_at timestamptz,
        confirmed_by integer REFERENCES users(id) ON DELETE SET NULL,
        confirmed_at timestamptz,
        reject_note text,
        fine_amount integer NOT NULL DEFAULT 0,
        fined_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (group_id, student_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS group_results_teacher_idx ON group_results (teacher_id, status)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS group_results`);
    await queryRunner.query(`DROP TABLE IF EXISTS result_rules`);
    await queryRunner.query(`ALTER TABLE groups DROP COLUMN IF EXISTS result_deadline, DROP COLUMN IF EXISTS ended_by, DROP COLUMN IF EXISTS ended_at`);
  }
}
