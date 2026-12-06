import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Savollarga ixtiyoriy mavzu (zaif mavzularni aniqlash uchun) va guruhga o'qituvchi
 * (o'quvchi guruhga qo'shilganda o'qituvchiga bildirishnoma borishi uchun).
 */
export class TopicsAndGroupTeacher1797800000000 implements MigrationInterface {
  name = 'TopicsAndGroupTeacher1797800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "exam_questions" ADD "topic" varchar(120) NOT NULL DEFAULT ''`);
    await queryRunner.query(
      `ALTER TABLE "groups" ADD "teacher_user_id" integer REFERENCES "users"("id") ON DELETE SET NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "groups" DROP COLUMN "teacher_user_id"`);
    await queryRunner.query(`ALTER TABLE "exam_questions" DROP COLUMN "topic"`);
  }
}
