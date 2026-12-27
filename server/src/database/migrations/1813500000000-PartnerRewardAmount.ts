import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Yoshulli har hamkorga alohida mukofot summasi qo'yadi; NULL bo'lsa umumiy summa (sales_settings.partner_reward) ishlaydi. */
export class PartnerRewardAmount1813500000000 implements MigrationInterface {
  name = 'PartnerRewardAmount1813500000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sales_partners ADD COLUMN IF NOT EXISTS reward_amount integer CHECK (reward_amount IS NULL OR reward_amount BETWEEN 0 AND 100000000)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE sales_partners DROP COLUMN IF EXISTS reward_amount`);
  }
}
