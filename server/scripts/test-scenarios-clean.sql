-- Qo'lda sinov uchun yaratilgan "Test · ..." ma'lumotlarni o'chiradi (boshqa ma'lumotga tegmaydi).
--   docker exec -i today-talim-db psql -U today_admin -d today_talim < server/scripts/test-scenarios-clean.sql
BEGIN;
DELETE FROM payments WHERE student_id IN (SELECT id FROM student_intakes WHERE full_name LIKE 'Test · %');
DELETE FROM school_groups WHERE name LIKE 'Test · %';   -- darslar, jurnal va jurnal o'quvchilari ham ketadi
DELETE FROM groups WHERE name LIKE 'Test · %';          -- a'zolar va ketish yozuvlari ham ketadi
DELETE FROM student_intakes WHERE full_name LIKE 'Test · %';
COMMIT;
SELECT 'qolgan Test · guruhlar' AS tekshiruv, count(*) FROM groups WHERE name LIKE 'Test · %'
UNION ALL SELECT 'qolgan Test · o''quvchilar', count(*) FROM student_intakes WHERE full_name LIKE 'Test · %';
