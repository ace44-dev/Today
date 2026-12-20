import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Saytdagi o'qituvchilar bo'limiga boshlang'ich migratsiya (1799100000000) soxta namuna yozuvlarni qo'ygan edi.
 * Faqat aynan o'sha namuna qatorlar (ism va rasm yo'li bir xil) o'chiriladi: admin o'zgartirgan yoki
 * o'zi qo'shgan haqiqiy o'qituvchilarga tegilmaydi.
 */
export class RemoveSeedSiteTeachers1805900000000 implements MigrationInterface {
  name = 'RemoveSeedSiteTeachers1805900000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      DELETE FROM site_teachers
      WHERE (name, image_url) IN (
        ('Aziza Karimova', '/teachers/aziza.png'),
        ('Sardor Matyoqubov', '/teachers/sardor.png'),
        ('Madina Yusupova', '/teachers/madina.png'),
        ('Bekzod Ollaberganov', '/teachers/bekzod.png')
      )`);
  }

  public async down(): Promise<void> {
    // Soxta namuna ma'lumotni qaytarish ma'nosiz: bu migratsiya orqaga qaytarilmaydi.
  }
}
