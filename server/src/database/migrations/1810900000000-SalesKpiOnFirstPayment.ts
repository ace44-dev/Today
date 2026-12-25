import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Sotuv KPI'si lead o'quvchisi birinchi oylik to'lovni to'liq qilganda yoziladi (ro'yxatdan o'tgani yetarli emas). */
export class SalesKpiOnFirstPayment1810900000000 implements MigrationInterface {
  name = 'SalesKpiOnFirstPayment1810900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `UPDATE kpi_rules SET label = $1, hint = $2 WHERE key = 'sales_enrolled'`,
      ['Sotuv: lead o‘quvchi bo‘lib, 1-oylikni to‘ladi', 'Sotuvchiga biriktirilgan lead markazga kelib, birinchi oylik to‘lovni to‘liq qilganda (lead tug‘ilgan sana bo‘yicha topiladi)'],
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(
      `UPDATE kpi_rules SET label = $1, hint = $2 WHERE key = 'sales_enrolled'`,
      ['Sotuv: lead o‘quvchi bo‘lib keldi', 'Sotuvchi gaplashgan lead markazga kelib ro‘yxatdan o‘tganda (tug‘ilgan sana bo‘yicha topiladi)'],
    );
  }
}
