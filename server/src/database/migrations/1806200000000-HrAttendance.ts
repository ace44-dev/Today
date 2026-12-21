import type { MigrationInterface, QueryRunner } from 'typeorm';

/** HR davomat asosi: smenalar, filial joylashuvi (geofence) va kirish-chiqish yozuvlari. */
export class HrAttendance1806200000000 implements MigrationInterface {
  name = 'HrAttendance1806200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE filials ADD COLUMN IF NOT EXISTS geo_lat numeric(9,6)`);
    await q.query(`ALTER TABLE filials ADD COLUMN IF NOT EXISTS geo_lng numeric(9,6)`);
    await q.query(`ALTER TABLE filials ADD COLUMN IF NOT EXISTS geo_radius_m int NOT NULL DEFAULT 150`);

    await q.query(`
      CREATE TABLE hr_shifts (
        id serial PRIMARY KEY,
        name varchar(80) NOT NULL,
        start_time time NOT NULL,
        end_time time NOT NULL,
        grace_min int NOT NULL DEFAULT 10 CHECK (grace_min BETWEEN 0 AND 120),
        work_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5,6}',
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE UNIQUE INDEX hr_shifts_name_uq ON hr_shifts (lower(name))`);
    await q.query(`ALTER TABLE employees ADD COLUMN shift_id int REFERENCES hr_shifts(id) ON DELETE SET NULL`);

    await q.query(`
      CREATE TABLE hr_attendance (
        id serial PRIMARY KEY,
        employee_id int NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        filial_id int REFERENCES filials(id) ON DELETE SET NULL,
        work_date date NOT NULL,
        check_in_at timestamptz,
        check_in_lat numeric(9,6), check_in_lng numeric(9,6), check_in_dist_m int, check_in_photo text,
        check_out_at timestamptz,
        check_out_lat numeric(9,6), check_out_lng numeric(9,6), check_out_dist_m int, check_out_photo text,
        late_min int NOT NULL DEFAULT 0,
        early_leave_min int NOT NULL DEFAULT 0,
        flags text[] NOT NULL DEFAULT '{}',
        source varchar(12) NOT NULL DEFAULT 'app' CHECK (source IN ('app', 'manual')),
        review_status varchar(10) NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'ok', 'rejected')),
        reviewed_by int REFERENCES users(id) ON DELETE SET NULL,
        reviewed_at timestamptz,
        review_note text,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (employee_id, work_date)
      )`);
    await q.query(`CREATE INDEX hr_attendance_date_idx ON hr_attendance (work_date, filial_id)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS hr_attendance`);
    await q.query(`ALTER TABLE employees DROP COLUMN IF EXISTS shift_id`);
    await q.query(`DROP TABLE IF EXISTS hr_shifts`);
    await q.query(`ALTER TABLE filials DROP COLUMN IF EXISTS geo_radius_m, DROP COLUMN IF EXISTS geo_lng, DROP COLUMN IF EXISTS geo_lat`);
  }
}
