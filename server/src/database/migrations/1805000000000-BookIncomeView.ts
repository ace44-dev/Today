import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Moliya hisobotidagi «kitob tushumi»: o'quvchilar kitob uchun to'lagan pul (kitob oqimi, bekor qilinmagan sotuvlar).
 * Eski `book_payments` jadvali bo'sh qolgan (nashriyot portali yozadi, hisobot o'qimaydi); filialdan omborga
 * topshirilgan pul (`bf_payments`) ichki hisob-kitob, uni qo'shsak tushum ikki marta sanalardi.
 */
export class BookIncomeView1805000000000 implements MigrationInterface {
  name = 'BookIncomeView1805000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE VIEW "book_income" AS
      SELECT sp.id,
             s.branch_id AS branch,
             sp.amount,
             sp.created_at::date AS paid_at
      FROM bf_sale_payments sp
      JOIN bf_sales s ON s.id = sp.sale_id
      WHERE s.voided_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW "book_income"`);
  }
}
