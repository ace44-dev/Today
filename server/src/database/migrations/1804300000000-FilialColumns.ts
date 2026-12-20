import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ko'p filial, 1-bosqich: ma'lumot jadvallariga `filial_id` qo'shiladi, mavjud hamma yozuv Urganchga o'tadi.
 * - Majburiy ustunlar (`NOT NULL DEFAULT <Urganch>`): hali filialni bilmaydigan eski kod yozuvni Urganchga yozaveradi,
 *   2-bosqichdagi servislar esa filialni aniq beradi. Hamma servis o'tgach default olib tashlanadi (7-bosqich).
 * - Ixtiyoriy ustunlar: `applications` (sayt arizasi filialga keyin biriktiriladi), `events` (bo'sh = ikkala filial uchun umumiy),
 *   `kpi_entries` (xodimning o'sha paytdagi filiali; markaziy xodimda bo'sh).
 */
const REQUIRED = [
  'student_intakes',
  'school_students',
  'groups',
  'rooms',
  'payments',
  'expenses',
  'exam_events',
  'exam_tablets',
  'legal_cases',
  'purchases',
] as const;
const OPTIONAL = ['applications', 'events', 'kpi_entries'] as const;

export class FilialColumns1804300000000 implements MigrationInterface {
  name = 'FilialColumns1804300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const [urganch] = await queryRunner.query(`SELECT id FROM filials WHERE name = 'Urganch' ORDER BY id LIMIT 1`);
    if (!urganch) throw new Error('Urganch filiali topilmadi: avval 1804200000000-Filials migratsiyasi kerak.');
    const fid = Number(urganch.id);

    for (const table of REQUIRED) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS filial_id integer NOT NULL DEFAULT ${fid}`);
    }
    for (const table of OPTIONAL) {
      await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS filial_id integer`);
    }
    for (const table of [...REQUIRED, ...OPTIONAL]) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD CONSTRAINT "FK_${table}_filial" FOREIGN KEY (filial_id) REFERENCES filials(id) ON DELETE RESTRICT`,
      );
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_${table}_filial" ON "${table}" (filial_id)`);
    }
    // Mavjud KPI yozuvlari xodimning filialiga yoziladi (markaziy xodimda bo'sh qoladi).
    await queryRunner.query(`UPDATE kpi_entries k SET filial_id = u.filial_id FROM users u WHERE u.id = k.user_id AND k.filial_id IS NULL`);
    // Mavjud jurnal guruhlari va admin guruhlari bir filialda bo'lishi uchun.
    await queryRunner.query(
      `UPDATE groups g SET filial_id = sg.filial_id FROM school_groups sg WHERE sg.admin_group_id = g.id`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...REQUIRED, ...OPTIONAL]) {
      await queryRunner.query(`ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "FK_${table}_filial"`);
      await queryRunner.query(`DROP INDEX IF EXISTS "IDX_${table}_filial"`);
      await queryRunner.query(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS filial_id`);
    }
  }
}
