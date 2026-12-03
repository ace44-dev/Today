import type { MigrationInterface, QueryRunner } from 'typeorm';

export class LinkTelegramTeacher1797500000000 implements MigrationInterface {
  name = 'LinkTelegramTeacher1797500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "teachers" ADD "telegram_user_id" bigint`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_teachers_telegram_user_id" ON "teachers" ("telegram_user_id") WHERE "telegram_user_id" IS NOT NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_teachers_telegram_user_id"`);
    await queryRunner.query(`ALTER TABLE "teachers" DROP COLUMN "telegram_user_id"`);
  }
}
