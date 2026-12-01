/**
 * Demo ma'lumotlar: sinflar (xonalar), guruhlar va turli holatdagi o'quvchilar.
 *
 *   node scripts/seed-demo.mjs            # yaratadi (demo allaqachon bor bo'lsa to'xtaydi)
 *   node scripts/seed-demo.mjs --reset    # avval demo ma'lumotlarni o'chirib, qayta yaratadi
 *   node scripts/seed-demo.mjs --clean    # faqat demo ma'lumotlarni o'chiradi
 *
 * Demo yozuvlar quyidagicha belgilanadi (boshqa ma'lumotlarga tegilmaydi):
 *   o'quvchilar: telefon "+998 90 000 …", guruhlar: nomida "· demo", sinflar: izohi "demo".
 */
import 'dotenv/config';
import pg from 'pg';

const { Client } = pg;
const args = new Set(process.argv.slice(2));

const client = new Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

const DEMO_PHONE = '+998 90 000 %';
const DEMO_GROUP = '% · demo';

// ---------- Sinflar va guruhlar ----------
const ROOMS = [
  { name: '101-xona', capacity: 14 },
  { name: '102-xona', capacity: 12 },
  { name: '103-xona', capacity: 16 },
];

const GROUPS = [
  { key: 'm1', name: 'Matematika A1 · demo', subject: 'Matematika', level: 1, capacity: 12, room: '101-xona' },
  { key: 'm2', name: 'Matematika B2 · demo', subject: 'Matematika', level: 2, capacity: 10, room: '102-xona' },
  { key: 'e1', name: 'Ingliz tili A1 · demo', subject: 'Ingliz tili', level: 1, capacity: 12, room: '103-xona' },
  { key: 'e2', name: 'Ingliz tili B1 · demo', subject: 'Ingliz tili', level: 2, capacity: 10, room: '103-xona' },
  { key: 'f1', name: 'Fizika A1 · demo', subject: 'Fizika', level: 1, capacity: 8, room: '102-xona' },
  { key: 'i3', name: 'IELTS Pro · demo', subject: 'IELTS', level: 3, capacity: 8, room: '101-xona' },
];

// ---------- O'quvchilar ----------
// holat: waiting (imtihon kutmoqda) | partial (bir fan topshirgan, "testing") |
//        tested (hammasi topshirgan) | grouped (guruhga biriktirilgan)
// natijalar: fan -> to'g'ri javoblar soni (30 dan). Daraja ballga qarab: <=18 -> 1, <=26 -> 2, aks holda 3.
const STUDENTS = [
  ['Dilnoza Rahimova', 7, ['Matematika'], 'waiting'],
  ['Sardor Qodirov', 9, ['Ingliz tili'], 'waiting'],
  ['Madina Yusupova', 5, ['Ona tili va adabiyoti'], 'waiting'],
  ['Jasur Karimov', 10, ['IELTS'], 'waiting'],
  ['Aziza Ismoilova', 8, ['Kimyo', 'Biologiya'], 'waiting'],
  ['Bobur Tursunov', 11, ['Fizika', 'Matematika'], 'waiting'],

  ['Shahzod Nazarov', 9, ['Matematika', 'Fizika'], 'partial', { Matematika: 21 }],
  ['Zilola Abdullayeva', 6, ['Ingliz tili', 'Ona tili va adabiyoti'], 'partial', { 'Ingliz tili': 14 }],
  ['Otabek Xolmatov', 10, ['IELTS', 'Ingliz tili'], 'partial', { IELTS: 27 }],
  ['Nigora Sobirova', 7, ['Matematika', 'Biologiya'], 'partial', { Matematika: 12 }],

  ['Feruza Ergasheva', 8, ['Matematika'], 'tested', { Matematika: 24 }],
  ['Mirzo Aliyev', 9, ['Fizika'], 'tested', { Fizika: 16 }],
  ['Sevara Hamidova', 11, ['IELTS'], 'tested', { IELTS: 28 }],
  ['Behruz Normatov', 6, ['Ingliz tili'], 'tested', { 'Ingliz tili': 18 }],
  ['Gulnora Saidova', 10, ['Kimyo'], 'tested', { Kimyo: 22 }],
  ['Doston Rustamov', 7, ['Matematika', 'Ingliz tili'], 'tested', { Matematika: 15, 'Ingliz tili': 25 }],

  ['Kamola Davronova', 7, ['Matematika'], 'grouped', { Matematika: 14 }],
  ['Anvar Mirzayev', 8, ['Matematika'], 'grouped', { Matematika: 11 }],
  ['Hilola Qosimova', 6, ['Matematika'], 'grouped', { Matematika: 17 }],
  ['Javohir Tojiboyev', 9, ['Matematika'], 'grouped', { Matematika: 23 }],
  ['Munisa Ortiqova', 10, ['Matematika'], 'grouped', { Matematika: 25 }],
  ['Ulug‘bek Sodiqov', 8, ['Ingliz tili'], 'grouped', { 'Ingliz tili': 13 }],
  ['Shaxnoza Zokirova', 9, ['Ingliz tili'], 'grouped', { 'Ingliz tili': 22 }],
  ['Akmal Boboqulov', 11, ['Fizika'], 'grouped', { Fizika: 12 }],
  ['Laylo Mamatqulova', 11, ['IELTS'], 'grouped', { IELTS: 29 }],
];

const DISTRICTS = ['Urganch shahri', 'Xiva shahri', 'Bog‘ot tumani', 'Gurlan tumani', 'Shovot tumani', 'Xonqa tumani', 'Yangiariq tumani'];
const MAHALLAS = ['Navoiy', 'Mustaqillik', 'Gulshan', 'Bahor', 'Do‘stlik', 'Sharq'];
const STREETS = ['A. Navoiy ko‘chasi', 'Mustaqillik ko‘chasi', 'Al-Xorazmiy ko‘chasi', 'Bog‘ishamol ko‘chasi'];
const SCHOOLS = ['3-maktab', '12-maktab', '7-maktab', '21-maktab', '1-sonli ixtisoslashtirilgan maktab'];
const JOBS = ['Shifokor', 'O‘qituvchi', 'Muhandis', 'Tadbirkor', 'Haydovchi', 'Hamshira', 'Savdogar', 'Buxgalter'];
const FATHERS = ['Rustam', 'Bahodir', 'Alisher', 'Farhod', 'Sherzod', 'Ulug‘bek', 'Anvar'];
const MOTHERS = ['Malika', 'Gulnora', 'Dilfuza', 'Nodira', 'Sevara', 'Zulfiya', 'Mohira'];
const SOURCES = ['Telegram', 'Instagram', 'Do‘stimdan', 'Televidenie'];
const GOALS = [
  'Imtihonga tayyorlanish',
  'Fan bo‘yicha bilimni chuqurlashtirish',
  'Xalqaro sertifikat olish',
  'Maktab dasturidan oldinga o‘tish',
];

const levelOf = (score) => (score <= 18 ? 1 : score <= 26 ? 2 : 3);
const phone = (prefix, n) => `+998 ${prefix} 000 ${String(Math.floor(n / 100) % 100).padStart(2, '0')} ${String(n % 100).padStart(2, '0')}`;
const daysAgo = (days, minutes = 0) => new Date(Date.now() - days * 86_400_000 - minutes * 60_000);

async function clean() {
  const { rows } = await client.query(
    `SELECT COUNT(*)::int AS payments FROM payments p
     JOIN student_intakes s ON s.id = p.student_id WHERE s.phone1 LIKE $1`,
    [DEMO_PHONE],
  );
  if (rows[0].payments > 0) {
    throw new Error(
      `Demo o'quvchilarga ${rows[0].payments} ta to'lov bog'langan; moliya yozuvlari o'chirilmaydi. Avval ularni o'zingiz hal qiling.`,
    );
  }
  const students = await client.query(`DELETE FROM student_intakes WHERE phone1 LIKE $1`, [DEMO_PHONE]);
  const groups = await client.query(`DELETE FROM groups WHERE name LIKE $1`, [DEMO_GROUP]);
  const rooms = await client.query(`DELETE FROM rooms WHERE note = 'demo'`);
  return { students: students.rowCount, groups: groups.rowCount, rooms: rooms.rowCount };
}

async function seed() {
  const existing = await client.query(`SELECT COUNT(*)::int AS n FROM student_intakes WHERE phone1 LIKE $1`, [DEMO_PHONE]);
  if (existing.rows[0].n > 0) {
    throw new Error('Demo ma‘lumotlar allaqachon bor. Qayta yaratish uchun: node scripts/seed-demo.mjs --reset');
  }

  const admin = await client.query(`SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1`);
  const adminId = admin.rows[0]?.id ?? null;

  // Sinflar
  const roomIds = {};
  for (const room of ROOMS) {
    const found = await client.query(`SELECT id FROM rooms WHERE name = $1`, [room.name]);
    if (found.rows[0]) {
      roomIds[room.name] = found.rows[0].id; // mavjud sinfga tegilmaydi
    } else {
      const created = await client.query(
        `INSERT INTO rooms (name, capacity, note) VALUES ($1, $2, 'demo') RETURNING id`,
        [room.name, room.capacity],
      );
      roomIds[room.name] = created.rows[0].id;
    }
  }

  // Guruhlar
  const groupIds = {};
  for (const group of GROUPS) {
    const created = await client.query(
      `INSERT INTO groups (name, subject, level, capacity, room_id) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [group.name, group.subject, group.level, group.capacity, roomIds[group.room]],
    );
    groupIds[group.key] = created.rows[0].id;
  }
  const groupFor = (subject, level) =>
    GROUPS.find((g) => g.subject === subject && g.level === level);

  // O'quvchilar
  let n = 0;
  const memberCounts = {};
  for (const [fullName, grade, subjects, state, scores = {}] of STUDENTS) {
    n += 1;
    // Familiya: "Rahimova" -> otasi "Rahimov", onasi "Rahimova"
    const surname = fullName.split(' ').at(-1);
    const maleSurname = surname.replace(/(ov|ev)a$/, '$1');
    const femaleSurname = /(ov|ev)$/.test(maleSurname) ? `${maleSurname}a` : maleSurname;
    // Imtihon kutayotganlar bugun ro'yxatga olingan (examiner paneli faqat bugungi navbatni ko'rsatadi).
    const createdAt = state === 'waiting' ? daysAgo(0, n * 4) : daysAgo(n % 8, n * 17);

    const testResults = subjects
      .filter((subject) => scores[subject] !== undefined)
      .map((subject, index) => ({
        subject,
        score: scores[subject],
        total: 30,
        reached_level: levelOf(scores[subject]),
        completed_at: new Date(createdAt.getTime() + (index + 1) * 40 * 60_000).toISOString(),
      }));

    const status = state === 'waiting' ? 'waiting' : state === 'partial' ? 'testing' : state === 'tested' ? 'tested' : 'grouped';
    const examStatus = state === 'waiting' ? 'waiting' : 'completed';

    const inserted = await client.query(
      `INSERT INTO student_intakes
        (full_name, phone1, phone2, birth_date, district, mahalla, street, house_no, school, grade,
         father_name, father_job, father_phone, mother_name, mother_job, mother_phone,
         subjects, medium, goal, source, consent, test_results, status, registered_by,
         exam_status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,true,$21::jsonb,$22,$23,$24,$25)
       RETURNING id`,
      [
        fullName,
        phone('90', n),
        phone('91', n),
        `${2026 - (grade + 6)}-${String((n % 12) + 1).padStart(2, '0')}-${String((n % 27) + 1).padStart(2, '0')}`,
        DISTRICTS[n % DISTRICTS.length],
        MAHALLAS[n % MAHALLAS.length],
        STREETS[n % STREETS.length],
        String((n % 40) + 1),
        SCHOOLS[n % SCHOOLS.length],
        `${grade}-sinf`,
        `${FATHERS[n % FATHERS.length]} ${maleSurname}`,
        JOBS[n % JOBS.length],
        phone('93', n),
        `${MOTHERS[n % MOTHERS.length]} ${femaleSurname}`,
        JOBS[(n + 3) % JOBS.length],
        phone('94', n),
        subjects,
        n % 9 === 0 ? 'Rus' : 'O‘zbek',
        GOALS[n % GOALS.length],
        SOURCES[n % SOURCES.length],
        JSON.stringify(testResults),
        status,
        adminId,
        examStatus,
        createdAt,
      ],
    );

    if (state === 'grouped') {
      for (const subject of subjects) {
        const group = groupFor(subject, levelOf(scores[subject]));
        if (!group) continue;
        memberCounts[group.key] = (memberCounts[group.key] ?? 0) + 1;
        if (memberCounts[group.key] > group.capacity) throw new Error(`${group.name} sig'imi yetmadi`);
        await client.query(`INSERT INTO group_members (group_id, student_id) VALUES ($1, $2)`, [groupIds[group.key], inserted.rows[0].id]);
      }
    }
  }
  return { students: STUDENTS.length, groups: GROUPS.length, rooms: ROOMS.length, memberCounts };
}

try {
  await client.connect();
  await client.query('BEGIN');
  if (args.has('--clean')) {
    console.log('O‘chirildi:', await clean());
  } else {
    if (args.has('--reset')) console.log('Eski demo o‘chirildi:', await clean());
    console.log('Yaratildi:', await seed());
  }
  await client.query('COMMIT');
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Xatolik:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
