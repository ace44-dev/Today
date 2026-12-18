import { MigrationInterface, QueryRunner } from 'typeorm';

/** Sinf nomi endi har filialda alohida (Shovotda ham "101-xona" bo'lishi mumkin). */
export class RoomsUniquePerFilial1804400000000 implements MigrationInterface {
  name = 'RoomsUniquePerFilial1804400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE rooms DROP CONSTRAINT IF EXISTS rooms_name_key`);
    await queryRunner.query(`DROP INDEX IF EXISTS rooms_name_key`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_rooms_filial_name" ON rooms (filial_id, name)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_rooms_filial_name"`);
    await queryRunner.query(`ALTER TABLE rooms ADD CONSTRAINT rooms_name_key UNIQUE (name)`);
  }
}
