-- Qo'lda sinov uchun kichik to'plam: guruhlar, o'quvchilar va davomat holatlari. Hammasi "Test · " bilan boshlanadi.
-- Qayta ishga tushirsa, avval eski "Test · " ma'lumotlarni o'chirib, yangidan yaratadi.
--   docker exec -i today-talim-db psql -U today_admin -d today_talim < server/scripts/test-scenarios.sql
--   O'chirish: server/scripts/test-scenarios-clean.sql
-- Darslar sanasi bugundan hisoblanadi, shuning uchun "ketma-ket kelmagan" doim yaqinda bo'lib ko'rinadi.
-- Bugungi jadval hozirgi vaqtdan hisoblanadi (Toshkent): Matematika 40 daqiqa oldin boshlangan (muddat o'tgan, davomat olinmagan),
-- Fizika 2,5 soat oldin (davomat olingan, 2 ta kelmagan), IELTS 2 soatdan keyin. Kechasi 00:40 dan oldin ishga tushirmang.
\set ON_ERROR_STOP on
BEGIN;

DELETE FROM payments WHERE student_id IN (SELECT id FROM student_intakes WHERE full_name LIKE 'Test · %');
DELETE FROM school_groups WHERE name LIKE 'Test · %';
DELETE FROM groups WHERE name LIKE 'Test · %';
DELETE FROM student_intakes WHERE full_name LIKE 'Test · %';

DO $$
DECLARE
  teacher_uid int;
  teacher_pk  int;
  filial      int;
  g_math      int;
  g_ielts     int;
  g_fiz       int;
  sg_math     int;
  sg_ielts    int;
  sg_fiz      int;
  ts          timestamp := now() AT TIME ZONE 'Asia/Tashkent';
  tdate       date := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  dow         int := extract(isodow FROM (now() AT TIME ZONE 'Asia/Tashkent'))::int;
  room_math   int;
  room_fiz    int;
  room_ielts  int;
  sched_math  jsonb;
  sched_fiz   jsonb;
  sched_ielts jsonb;
  offsets     int[] := ARRAY[-14, -12, -10, -7, -5, -3, -1];
  lessons     int[] := ARRAY[]::int[];
  lid         int;
  i           int;
  rec         record;
  iid         uuid;
  sid         int;
  ch          text;
BEGIN
  SELECT id INTO teacher_uid FROM users WHERE role = 'teacher' AND is_active ORDER BY id LIMIT 1;
  IF teacher_uid IS NULL THEN RAISE EXCEPTION 'Faol o‘qituvchi topilmadi: avval Xodimlar bo‘limida o‘qituvchi yarating.'; END IF;
  INSERT INTO teachers (user_id) VALUES (teacher_uid) ON CONFLICT (user_id) DO NOTHING;
  SELECT id INTO teacher_pk FROM teachers WHERE user_id = teacher_uid;
  SELECT id INTO filial FROM filials ORDER BY id LIMIT 1;

  SELECT id INTO room_math  FROM rooms ORDER BY id LIMIT 1 OFFSET 0;
  SELECT id INTO room_fiz   FROM rooms ORDER BY id LIMIT 1 OFFSET 1;
  SELECT id INTO room_ielts FROM rooms ORDER BY id LIMIT 1 OFFSET 2;
  sched_math  := jsonb_build_array(jsonb_build_object('day_of_week', dow, 'start_time', to_char(ts - interval '40 minutes',  'HH24:MI'), 'end_time', to_char(ts + interval '50 minutes',  'HH24:MI')));
  sched_fiz   := jsonb_build_array(jsonb_build_object('day_of_week', dow, 'start_time', to_char(ts - interval '150 minutes', 'HH24:MI'), 'end_time', to_char(ts - interval '60 minutes',  'HH24:MI')));
  sched_ielts := jsonb_build_array(jsonb_build_object('day_of_week', dow, 'start_time', to_char(ts + interval '120 minutes', 'HH24:MI'), 'end_time', to_char(ts + interval '210 minutes', 'HH24:MI')));

  INSERT INTO groups (name, subject, level, capacity, teacher_user_id, monthly_fee, schedule, room_id)
    VALUES ('Test · Matematika', 'Matematika', 1, 15, teacher_uid, 450000, sched_math, room_math) RETURNING id INTO g_math;
  INSERT INTO groups (name, subject, level, capacity, teacher_user_id, monthly_fee, schedule, room_id)
    VALUES ('Test · Fizika', 'Fizika', 1, 15, teacher_uid, 450000, sched_fiz, room_fiz) RETURNING id INTO g_fiz;
  INSERT INTO groups (name, subject, level, capacity, teacher_user_id, monthly_fee, schedule, room_id)
    VALUES ('Test · IELTS', 'IELTS', 1, 15, teacher_uid, 600000, sched_ielts, room_ielts) RETURNING id INTO g_ielts;
  INSERT INTO school_groups (name, teacher_id, filial_id, schedule, admin_group_id)
    VALUES ('Test · Matematika', teacher_pk, filial, sched_math, g_math) RETURNING id INTO sg_math;
  INSERT INTO school_groups (name, teacher_id, filial_id, schedule, admin_group_id)
    VALUES ('Test · Fizika', teacher_pk, filial, sched_fiz, g_fiz) RETURNING id INTO sg_fiz;
  INSERT INTO school_groups (name, teacher_id, filial_id, schedule, admin_group_id)
    VALUES ('Test · IELTS', teacher_pk, filial, sched_ielts, g_ielts) RETURNING id INTO sg_ielts;

  -- Matematika guruhida 7 ta o'tgan dars, davomati olingan.
  FOREACH i IN ARRAY offsets LOOP
    INSERT INTO lesson_plans (group_id, lesson_date, topic, created_by, attendance_by, attendance_role, attendance_at)
      VALUES (sg_math, tdate + i, 'Test dars', teacher_uid, teacher_uid, 'teacher', (tdate + i + time '10:30')::timestamptz)
      RETURNING id INTO lid;
    lessons := lessons || lid;
  END LOOP;

  -- Har o'quvchining davomati 7 ta belgi bilan: P keldi, A kelmadi, L kechikdi (eskidan yangiga).
  FOR rec IN SELECT * FROM (VALUES
    ('Test · Ali Karimov',       '+998901000001', 'PPPPAAA'),  -- oxirgi 3 dars kelmagan: ro'yxatda
    ('Test · Vali Rahimov',      '',              'PPAAAAA'),  -- oxirgi 5 dars kelmagan, telefon yo'q: ro'yxatda, qizil
    ('Test · Gulnora Saidova',   '+998901000003', 'PAAAAPA'),  -- faqat oxirgi dars: ro'yxatda yo'q (orada kelgan)
    ('Test · Madina Yusupova',   '+998901000004', 'PPPAAAL'),  -- oxirgisida kechikdi: ro'yxatda yo'q
    ('Test · Sardor Aliyev',     '+998901000005', 'PPPPPPP')   -- doim kelgan: guruhdan chiqarishni sinash uchun
  ) AS t(name, phone, pattern) LOOP
    INSERT INTO student_intakes (full_name, phone1, grade, subjects, status, deal_status)
      VALUES (rec.name, rec.phone, '9-sinf', ARRAY['Matematika'], 'grouped', 'agreed') RETURNING id INTO iid;
    INSERT INTO group_members (group_id, student_id, joined_at) VALUES (g_math, iid, now() - interval '15 days');
    INSERT INTO school_students (group_id, full_name, grade, intake_id) VALUES (sg_math, rec.name, '9-sinf', iid) RETURNING id INTO sid;
    FOR i IN 1..7 LOOP
      ch := substr(rec.pattern, i, 1);
      INSERT INTO lesson_journal_entries (lesson_id, student_id, attendance)
        VALUES (lessons[i], sid, CASE ch WHEN 'A' THEN 'absent' WHEN 'L' THEN 'late' ELSE 'present' END);
    END LOOP;
  END LOOP;

  -- Fizika guruhi: bugungi dars (davomati o'qituvchi tomonidan olingan), 2 ta o'quvchi kelmagan. Ota-ona raqamlari bilan.
  INSERT INTO lesson_plans (group_id, lesson_date, topic, created_by, attendance_by, attendance_role, attendance_at)
    VALUES (sg_fiz, tdate, 'Test dars', teacher_uid, teacher_uid, 'teacher', now() - interval '1 hour') RETURNING id INTO lid;
  FOR rec IN SELECT * FROM (VALUES
    ('Test · Dilnoza Hasanova', '+998901000011', 'Rustam', '+998901000012', 'Gulchehra', '+998901000013', '+998901000014', 'absent'),
    ('Test · Otabek Sodiqov',   '+998901000015', 'Sherzod', '+998901000016', 'Nargiza', '+998901000017', '',              'present'),
    ('Test · Zarina Ismoilova', '+998901000018', 'Anvar',   '',              'Malika',  '+998901000019', '+998901000020', 'absent')
  ) AS t(name, phone, father, father_phone, mother, mother_phone, extra_father, att) LOOP
    INSERT INTO student_intakes (full_name, phone1, grade, subjects, status, deal_status, father_name, father_phone, mother_name, mother_phone, extra_phones)
      VALUES (rec.name, rec.phone, '8-sinf', ARRAY['Fizika'], 'grouped', 'agreed', rec.father, rec.father_phone, rec.mother, rec.mother_phone,
              jsonb_build_object('student', '[]'::jsonb, 'father', CASE WHEN rec.extra_father = '' THEN '[]'::jsonb ELSE jsonb_build_array(rec.extra_father) END, 'mother', '[]'::jsonb))
      RETURNING id INTO iid;
    INSERT INTO group_members (group_id, student_id, joined_at) VALUES (g_fiz, iid, now() - interval '12 days');
    INSERT INTO school_students (group_id, full_name, grade, intake_id) VALUES (sg_fiz, rec.name, '8-sinf', iid) RETURNING id INTO sid;
    INSERT INTO lesson_journal_entries (lesson_id, student_id, attendance) VALUES (lid, sid, rec.att);
  END LOOP;

  -- IELTS guruhi: bugun keyinroq boshlanadi, ikki o'quvchi (chiqarishni yana bir guruhda sinash uchun).
  FOR rec IN SELECT * FROM (VALUES
    ('Test · Aziza Nurmatova', '+998901000006'),
    ('Test · Jasur Ergashev',  '+998901000007')
  ) AS t(name, phone) LOOP
    INSERT INTO student_intakes (full_name, phone1, grade, subjects, status, deal_status)
      VALUES (rec.name, rec.phone, '11-sinf', ARRAY['IELTS'], 'grouped', 'agreed') RETURNING id INTO iid;
    INSERT INTO group_members (group_id, student_id, joined_at) VALUES (g_ielts, iid, now() - interval '10 days');
    INSERT INTO school_students (group_id, full_name, grade, intake_id) VALUES (sg_ielts, rec.name, '11-sinf', iid);
  END LOOP;

  -- Avval ketgan ikki o'quvchi: "Ketganlar" oynasida tayyor ko'rinsin.
  INSERT INTO student_intakes (full_name, phone1, grade, subjects, status, deal_status)
    VALUES ('Test · Bobur Tursunov', '+998901000008', '9-sinf', ARRAY['Matematika'], 'waiting', 'agreed') RETURNING id INTO iid;
  INSERT INTO group_departures (group_id, student_id, reason, note, created_at)
    VALUES (g_math, iid, 'price', 'Oyligi yetmayapti', now() - interval '6 days');
  INSERT INTO student_intakes (full_name, phone1, grade, subjects, status, deal_status)
    VALUES ('Test · Nodira Qodirova', '+998901000009', '11-sinf', ARRAY['IELTS'], 'waiting', 'agreed') RETURNING id INTO iid;
  INSERT INTO group_departures (group_id, student_id, reason, note, created_at)
    VALUES (g_ielts, iid, 'schedule', 'Kechki guruh kerak', now() - interval '20 days');
END $$;

COMMIT;

SELECT g.name AS guruh, count(m.*) AS "o'quvchi" FROM groups g LEFT JOIN group_members m ON m.group_id = g.id WHERE g.name LIKE 'Test · %' GROUP BY g.name ORDER BY g.name;
