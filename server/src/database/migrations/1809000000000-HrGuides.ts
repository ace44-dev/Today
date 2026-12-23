import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Yo'riqnoma: HR xodimlar uchun video (YouTube havola yoki yuklangan fayl), matn, PDF va unga bog'langan test.
 * Kimga ko'rinishi: hamma, faqat sinovdagilar yoki faqat ishdagilar; bo'lim yoki lavozim bilan toraytirish mumkin.
 * `hr_guide_views` kim qachon ochganini saqlaydi (HR ko'radi).
 */
export class HrGuides1809000000000 implements MigrationInterface {
  name = 'HrGuides1809000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS hr_guides (
        id serial PRIMARY KEY,
        title varchar(160) NOT NULL,
        description varchar(600),
        body text,
        video_url varchar(500),
        file_url varchar(500),
        audience varchar(20) NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'probation', 'active')),
        department_id integer REFERENCES hr_departments(id) ON DELETE SET NULL,
        position_id integer REFERENCES hr_positions(id) ON DELETE SET NULL,
        test_paper_id integer REFERENCES hr_test_papers(id) ON DELETE SET NULL,
        is_published boolean NOT NULL DEFAULT false,
        sort integer NOT NULL DEFAULT 0,
        created_by integer REFERENCES users(id) ON DELETE SET NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS hr_guide_views (
        guide_id integer NOT NULL REFERENCES hr_guides(id) ON DELETE CASCADE,
        employee_id integer NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        first_viewed_at timestamptz NOT NULL DEFAULT now(),
        last_viewed_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (guide_id, employee_id)
      )`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS hr_guide_views`);
    await queryRunner.query(`DROP TABLE IF EXISTS hr_guides`);
  }
}
