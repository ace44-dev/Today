/**
 * Demo ma'lumotlar: sinflar, guruhlar, o'quvchilar, o'quvchi to'lovlari,
 * xarajatlar, kitoblar katalogi, kitob buyurtmalari (to'lovlar jurnali bilan)
 * va o'qituvchi moduli (o'qituvchilar, maktab guruhlari, dars rejalari, jurnal),
 * hamda o'tgan 12 oylik tarix (tugagan guruhlar, to'lovlar, buyurtmalar, saytdan arizalar).
 *
 *   node scripts/seed-demo.mjs            # yaratadi (demo allaqachon bor bo'lsa to'xtaydi)
 *   node scripts/seed-demo.mjs --reset    # avval demo ma'lumotlarni o'chirib, qayta yaratadi
 *   node scripts/seed-demo.mjs --clean    # faqat demo ma'lumotlarni o'chiradi
 *
 * Demo yozuvlar quyidagicha belgilanadi (boshqa ma'lumotlarga tegilmaydi):
 *   o'quvchilar: telefon "+998 90 000 …"; guruhlar: nomida "· demo"; sinflar: izohi "demo";
 *   to'lovlar/xarajatlar/buyurtmalar: izoh "Demo …" bilan boshlanadi; kitoblar: tavsifi "Demo kitob";
 *   o'qituvchilar: email "…@demo.local" (parol: Demo12345!); maktab guruhlari: nomida "· demo";
 *   arizalar: telefon "+998 90 000 …".
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { Client } = pg;
const args = new Set(process.argv.slice(2));

if (!args.has('--clean') && process.env.NODE_ENV === 'production') {
  // Demo akkauntlarining paroli ma'lum (Demo12345!), productionda bu orqa eshik bo'lardi.
  console.error('Demo ma‘lumotlar productionda yaratilmaydi (NODE_ENV=production).');
  process.exit(1);
}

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
const DEMO_NOTE = 'Demo%';
const DEMO_BOOK = 'Demo kitob';
const DEMO_EMAIL = '%@demo.local';
const DEMO_PASSWORD = 'Demo12345!';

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

// ---------- Moliya: o'quvchi to'lovlari ----------
const MONTHLY_FEE = { Matematika: 450_000, 'Ingliz tili': 500_000, Fizika: 450_000, IELTS: 700_000, Kimyo: 420_000 };
const METHODS = ['cash', 'card', 'transfer'];

// ---------- Kitoblar va buyurtmalar ----------
const BOOKS = [
  { title: 'Matematika 7-sinf', category: 'Darslik', subject: 'Matematika', grade: '7-sinf', price: 68_000, pages: 224, color: '#315b52' },
  { title: 'Ona tili 5-sinf', category: 'Darslik', subject: 'Ona tili va adabiyoti', grade: '5-sinf', price: 54_000, pages: 180, color: '#bd623f' },
  { title: 'IELTS Practice Tests', category: 'Chet tili', subject: 'IELTS', grade: '', price: 145_000, pages: 320, color: '#536b8c' },
  { title: 'English File Elementary', category: 'Chet tili', subject: 'Ingliz tili', grade: '', price: 120_000, pages: 168, color: '#b58a40' },
  { title: 'Biologiya atlas', category: 'Atlas', subject: 'Biologiya', grade: '', price: 98_000, pages: 96, color: '#59734e' },
  { title: 'Kimyo 8-sinf', category: 'Darslik', subject: 'Kimyo', grade: '8-sinf', price: 72_000, pages: 200, color: '#657997' },
  { title: 'Fizika 9-sinf', category: 'Darslik', subject: 'Fizika', grade: '9-sinf', price: 65_000, pages: 208, color: '#8c5e61' },
  { title: 'Rus tili 6-sinf', category: 'Chet tili', subject: 'Rus tili va adabiyoti', grade: '6-sinf', price: 58_000, pages: 176, color: '#63848a' },
  { title: 'Tarix 8-sinf', category: 'Darslik', subject: 'Tarix', grade: '8-sinf', price: 62_000, pages: 190, color: '#8a5a44' },
  { title: 'Geografiya atlas', category: 'Atlas', subject: 'Geografiya', grade: '', price: 110_000, pages: 104, color: '#4f7a6e' },
  { title: 'Ingliz tili grammatikasi', category: 'Chet tili', subject: 'Ingliz tili', grade: '', price: 85_000, pages: 240, color: '#7a6b9a' },
  { title: 'Huquq asoslari', category: 'Darslik', subject: 'Huquq', grade: '10-sinf', price: 70_000, pages: 160, color: '#9a6b4f' },
  // Narxi hali belgilanmagan maxsus nashr: buyurtmada narxni nashriyot kiritadi.
  { title: 'Maktab yilnomasi (maxsus nashr)', category: 'Maxsus', subject: '', grade: '', price: null, pages: 120, color: '#6b7a4f' },
];

// Buyurtma holati yo'li va har bosqich boshlanadigan vaqt (buyurtma berilgandan soat o'tib)
const PATH = ['new', 'accepted', 'printing', 'ready', 'delivering', 'delivered'];
const STEP_HOURS = { new: 0, accepted: 3, printing: 26, ready: 74, delivering: 98, delivered: 122, cancelled: 6 };
const STEP_NOTES = {
  new: 'Buyurtma berildi',
  accepted: 'Buyurtma qabul qilindi',
  printing: 'Bosishga yuborildi',
  ready: 'Tayyor, olib ketish mumkin',
  delivering: 'Kuryerga topshirildi',
  delivered: 'Yetkazib berildi',
};

// [filial, mijoz, [[kitob, soni], ...], holat, necha kun oldin, to'langan ulushi, qo'shimcha: { due, extra, reason }]
const ORDERS = [
  // Yangi
  ['Roziy', 'Dilnoza Rahimova', [['Matematika 7-sinf', 2], ['Ona tili 5-sinf', 1]], 'new', 0, 0, {}],
  ['Yunusobod', 'Sardor Qodirov', [['IELTS Practice Tests', 1]], 'new', 0, 0, { extra: 'Muqova yumshoq bo‘lsin.' }],
  ['Chilonzor', 'Madina Yusupova', [['Ona tili 5-sinf', 3], ['Rus tili 6-sinf', 1]], 'new', 1, 0, {}],
  ['Sergeli', 'Aziza Ismoilova', [['Kimyo 8-sinf', 1], ['Biologiya atlas', 1]], 'new', 1, 0, {}],
  // Qabul qilingan
  ['Roziy', 'Jasur Karimov', [['English File Elementary', 2]], 'accepted', 2, 0, { due: 6 }],
  ['Markaz', '', [['Maktab yilnomasi (maxsus nashr)', 30]], 'accepted', 2, 0, { extra: 'Narx hali kelishilmagan', due: 14 }],
  ['Chilonzor', 'Behruz Normatov', [['Tarix 8-sinf', 2]], 'accepted', 3, 0, {}],
  // Bosilmoqda
  ['Markaz', '', [['Matematika 7-sinf', 20], ['Fizika 9-sinf', 15]], 'printing', 4, 0.3, { due: 5, extra: 'Yangi o‘quv yili uchun' }],
  ['Yunusobod', 'Mirzo Aliyev', [['Fizika 9-sinf', 1]], 'printing', 4, 0, {}],
  ['Sergeli', 'Gulnora Saidova', [['Kimyo 8-sinf', 2], ['Huquq asoslari', 1]], 'printing', 5, 0.5, { due: 3 }],
  // Tayyor
  ['Yunusobod', 'Feruza Ergasheva', [['Matematika 7-sinf', 1], ['Fizika 9-sinf', 1]], 'ready', 6, 0.5, {}],
  ['Roziy', 'Shahzod Nazarov', [['Geografiya atlas', 2]], 'ready', 7, 1, {}],
  // Yetkazilmoqda (bittasining muddati o'tib ketgan)
  ['Chilonzor', 'Bobur Tursunov', [['Fizika 9-sinf', 2], ['Matematika 7-sinf', 1]], 'delivering', 8, 0.4, { due: 1 }],
  ['Markaz', '', [['IELTS Practice Tests', 6], ['Ingliz tili grammatikasi', 6]], 'delivering', 9, 0.5, { due: -2, extra: 'Muddat o‘tib ketgan, nashriyotga eslatilsin' }],
  ['Yunusobod', 'Otabek Xolmatov', [['IELTS Practice Tests', 1], ['Ingliz tili grammatikasi', 1]], 'delivering', 10, 0, {}],
  // Yetkazilgan
  ['Roziy', 'Kamola Davronova', [['Matematika 7-sinf', 1]], 'delivered', 12, 1, {}],
  ['Markaz', '', [['IELTS Practice Tests', 10], ['English File Elementary', 10]], 'delivered', 15, 0.7, { extra: 'Qolgan qismi keyingi oy to‘lanadi' }],
  ['Chilonzor', 'Anvar Mirzayev', [['Matematika 7-sinf', 1], ['Ona tili 5-sinf', 1]], 'delivered', 18, 1, {}],
  ['Roziy', 'Hilola Qosimova', [['Rus tili 6-sinf', 2]], 'delivered', 22, 1, {}],
  ['Yunusobod', 'Javohir Tojiboyev', [['Fizika 9-sinf', 1], ['Kimyo 8-sinf', 1]], 'delivered', 27, 1, {}],
  ['Sergeli', 'Munisa Ortiqova', [['Tarix 8-sinf', 1], ['Geografiya atlas', 1]], 'delivered', 33, 1, {}],
  ['Markaz', '', [['Matematika 7-sinf', 30], ['Ona tili 5-sinf', 30], ['Rus tili 6-sinf', 15]], 'delivered', 41, 1, { extra: 'Sentabr o‘quv yili partiyasi' }],
  ['Chilonzor', 'Ulug‘bek Sodiqov', [['English File Elementary', 1], ['Ingliz tili grammatikasi', 1]], 'delivered', 49, 1, {}],
  ['Roziy', 'Shaxnoza Zokirova', [['Ingliz tili grammatikasi', 2]], 'delivered', 58, 1, {}],
  ['Markaz', '', [['Biologiya atlas', 12], ['Kimyo 8-sinf', 12]], 'delivered', 67, 1, {}],
  // Bekor qilingan
  ['Yunusobod', 'Doston Rustamov', [['Biologiya atlas', 2]], 'cancelled', 6, 0, { reason: 'Mijoz rad etdi' }],
  ['Roziy', 'Akmal Boboqulov', [['Fizika 9-sinf', 1]], 'cancelled', 14, 0, { reason: 'Takroriy buyurtma' }],
  ['Markaz', '', [['Huquq asoslari', 10]], 'cancelled', 30, 0, { reason: 'Byudjet tasdiqlanmadi' }],
];

// ---------- O'qituvchi moduli ----------
const TEACHERS = [
  ['Nigora Karimova', 'teacher1@demo.local'],
  ['Rustam Tursunov', 'teacher2@demo.local'],
  ['Malika Usmonova', 'teacher3@demo.local'],
];

// kun: 1 = dushanba ... 7 = yakshanba. `today: true` bo'lsa bugungi kun ham jadvalga qo'shiladi.
// o'quvchi: [ism, sinf, bog'langan qabul o'quvchisi (bo'lsa), { b: boshlang'ich baho, t: o'zgarish (trend) }]
const SCHOOL_GROUPS = [
  {
    name: '7-A sinf · Matematika · demo', teacher: 0, days: [1, 3, 5], today: true, start: '15:00', end: '16:30', subject: 'Matematika',
    topics: ['Oddiy kasrlar', 'O‘nli kasrlar', 'Nisbat va proporsiya', 'Foizlar', 'Tenglamalar', 'Koordinata tekisligi', 'Burchaklar', 'Uchburchaklar'],
    students: [
      ['Kamola Davronova', '7-sinf', 'Kamola Davronova', { b: 3.4, t: 0.9 }],
      ['Doston Rustamov', '7-sinf', 'Doston Rustamov', { b: 4.3, t: -0.4 }],
      ['Nigora Sobirova', '7-sinf', 'Nigora Sobirova', { b: 3.0, t: 1.1 }],
      ['Dilnoza Rahimova', '7-sinf', null, { b: 4.6, t: 0 }],
      ['Asadbek Yo‘ldoshev', '7-sinf', null, { b: 2.6, t: 0.6 }],
      ['Muhlisa Egamberdiyeva', '7-sinf', null, { b: 3.8, t: 0 }],
      ['Sherzod Bekmurodov', '7-sinf', null, { b: 2.2, t: 1.3, rowdy: true }],
      ['Charos Nurmatova', '7-sinf', null, { b: 4.5, t: -0.7 }],
    ],
  },
  {
    name: '9-B sinf · Ingliz tili · demo', teacher: 1, days: [2, 4], start: '16:00', end: '17:30', subject: 'Ingliz tili',
    topics: ['Present Perfect', 'Past Simple vs Continuous', 'Conditionals (Type 1)', 'Modal verbs', 'Passive voice', 'Reported speech', 'Vocabulary: travel', 'Reading practice'],
    students: [
      ['Shaxnoza Zokirova', '9-sinf', 'Shaxnoza Zokirova', { b: 3.9, t: 0.3 }],
      ['Shahzod Nazarov', '9-sinf', 'Shahzod Nazarov', { b: 3.1, t: 0.8 }],
      ['Mirzo Aliyev', '9-sinf', 'Mirzo Aliyev', { b: 2.8, t: 0.5, rowdy: true }],
      ['Sardor Qodirov', '9-sinf', null, { b: 4.2, t: 0 }],
      ['Ziyoda Hasanova', '9-sinf', null, { b: 4.8, t: -0.2 }],
      ['Bekzod Ismoilov', '9-sinf', null, { b: 3.3, t: -0.9 }],
      ['Ro‘za Karimova', '9-sinf', null, { b: 3.6, t: 0.4 }],
    ],
  },
  {
    name: '5-A sinf · Ona tili · demo', teacher: 2, days: [1, 3], start: '14:00', end: '15:00', subject: 'Ona tili va adabiyoti',
    topics: ['Ot so‘z turkumi', 'Sifat', 'Fe’l zamonlari', 'Gap bo‘laklari', 'Imlo qoidalari', 'Ertak tahlili', 'Matn ustida ishlash', 'Diktant'],
    students: [
      ['Madina Yusupova', '5-sinf', null, { b: 4.1, t: 0.2 }],
      ['Anora Sultonova', '5-sinf', null, { b: 3.5, t: 0.6 }],
      ['Jahongir Shodiyev', '5-sinf', null, { b: 2.9, t: 0.9 }],
      ['Mohinur Rasulova', '5-sinf', null, { b: 4.7, t: -0.1 }],
      ['Abbos Tillayev', '5-sinf', null, { b: 3.2, t: -0.6, rowdy: true }],
      ['Zarina Olimova', '5-sinf', null, { b: 4.0, t: 0.1 }],
    ],
  },
  {
    name: '11-sinf · IELTS · demo', teacher: 1, days: [6], start: '10:00', end: '12:00', subject: 'IELTS',
    topics: ['Reading: True/False/Not Given', 'Listening: Section 2', 'Writing Task 1', 'Writing Task 2: essay structure', 'Speaking Part 2', 'Vocabulary: environment', 'Mock test (Reading)', 'Mock test (Listening)'],
    students: [
      ['Sevara Hamidova', '11-sinf', 'Sevara Hamidova', { b: 4.6, t: 0.2 }],
      ['Laylo Mamatqulova', '11-sinf', 'Laylo Mamatqulova', { b: 4.8, t: 0 }],
      ['Akmal Boboqulov', '11-sinf', 'Akmal Boboqulov', { b: 3.2, t: 1.0 }],
      ['Bobur Tursunov', '11-sinf', null, { b: 3.7, t: -0.5 }],
      ['Dildora Rahmonova', '11-sinf', null, { b: 4.1, t: 0.3 }],
    ],
  },
];

const HOMEWORKS = [
  'Darslikdagi mashqlarni bajarish (1–5)',
  'Yangi so‘zlarni yodlash va gap tuzish',
  'Mavzu bo‘yicha qisqa konspekt yozish',
  'Test savollarini yechish',
  'Tushunmagan joylarni belgilab kelish',
  'Mustaqil ish: 3 ta misol yechish',
];

// Tasodifiy emas, deterministik (har ishga tushirishda bir xil natija beradi).
function rand(a, b = 0) {
  let x = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ 0x5bd1e995;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
const localIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isoWeekday = (d) => ((d.getDay() + 6) % 7) + 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

async function seedSchool(adminId) {
  // Maktab va filial migratsiyada yaratilgan; bo'lmasa yaratamiz.
  let filial = (await client.query(
    `SELECT f.id FROM filials f JOIN schools s ON s.id = f.school_id ORDER BY f.id LIMIT 1`,
  )).rows[0];
  if (!filial) {
    const school = (await client.query(`INSERT INTO schools (name) VALUES ('Roziy') RETURNING id`)).rows[0];
    filial = (await client.query(`INSERT INTO filials (school_id, name) VALUES ($1, 'Asosiy filial') RETURNING id`, [school.id])).rows[0];
  }

  // Qabul bo'limidagi demo o'quvchilar (testi tugaganlari maktab o'quvchisi bilan bog'lanadi)
  const intakes = new Map();
  const intakeRows = await client.query(
    `SELECT id, full_name, test_results FROM student_intakes WHERE phone1 LIKE $1 AND exam_status = 'completed'`,
    [DEMO_PHONE],
  );
  for (const row of intakeRows.rows) intakes.set(row.full_name, row);

  // O'qituvchilar
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const teacherIds = [];
  for (const [fullName, email] of TEACHERS) {
    const user = (await client.query(
      `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, 'teacher') RETURNING id`,
      [fullName, email, passwordHash],
    )).rows[0];
    const teacher = (await client.query(`INSERT INTO teachers (user_id) VALUES ($1) RETURNING id`, [user.id])).rows[0];
    teacherIds.push(teacher.id);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = localIso(today);
  const counts = { teachers: TEACHERS.length, groups: 0, students: 0, lessons: 0, plannedLessons: 0, journalEntries: 0 };

  for (const [groupIndex, group] of SCHOOL_GROUPS.entries()) {
    const days = [...new Set(group.today ? [...group.days, isoWeekday(today)] : group.days)].sort((a, b) => a - b);
    const schedule = days.map((day) => ({ day_of_week: day, start_time: group.start, end_time: group.end }));
    const createdGroup = (await client.query(
      `INSERT INTO school_groups (name, teacher_id, filial_id, schedule) VALUES ($1, $2, $3, $4::jsonb) RETURNING id`,
      [group.name, teacherIds[group.teacher], filial.id, JSON.stringify(schedule)],
    )).rows[0];
    counts.groups += 1;

    // O'quvchilar
    const students = [];
    for (const [name, grade, intakeName, profile] of group.students) {
      const intake = intakeName ? intakes.get(intakeName) : null;
      const level = intake?.test_results?.length
        ? intake.test_results.map((r) => `${r.subject}: ${r.reached_level}-daraja`).join(' · ')
        : `${group.subject}: ${profile.b < 3 ? 1 : profile.b < 4 ? 2 : 3}-daraja`; // kirish darajasi o'quvchining baholariga mos
      const row = (await client.query(
        `INSERT INTO school_students (group_id, full_name, grade, admission_level, intake_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [createdGroup.id, name, grade, level.slice(0, 120), intake?.id ?? null],
      )).rows[0];
      students.push({ id: row.id, profile, index: students.length });
      counts.students += 1;
    }

    // Darslar: oxirgi 3 hafta (jurnal bilan), bugun va kelgusi hafta (faqat reja)
    const start = new Date(today);
    start.setDate(start.getDate() - 21);
    const lessonDates = [];
    for (let d = new Date(start); d <= new Date(today.getTime() + 7 * 86_400_000); d.setDate(d.getDate() + 1)) {
      if (days.includes(isoWeekday(d))) lessonDates.push(new Date(d));
    }
    const pastCount = lessonDates.filter((d) => localIso(d) < todayKey).length;

    for (const [lessonIndex, date] of lessonDates.entries()) {
      const key = localIso(date);
      const isPast = key < todayKey;
      const lesson = (await client.query(
        `INSERT INTO lesson_plans (group_id, lesson_date, topic, homework, created_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [createdGroup.id, key, group.topics[lessonIndex % group.topics.length], HOMEWORKS[(lessonIndex + groupIndex) % HOMEWORKS.length], adminId],
      )).rows[0];
      if (!isPast) {
        counts.plannedLessons += 1;
        continue; // bugungi va kelgusi darslar uchun jurnal hali to'ldirilmagan
      }
      counts.lessons += 1;

      for (const student of students) {
        const r1 = rand(groupIndex * 1000 + lessonIndex, student.index);
        const r2 = rand(groupIndex * 1000 + lessonIndex + 500, student.index + 50);
        const r3 = rand(groupIndex * 1000 + lessonIndex + 900, student.index + 99);
        const attendance = r1 < 0.09 ? 'absent' : r1 < 0.17 ? 'late' : 'present';
        const discipline = student.profile.rowdy
          ? (r2 < 0.35 ? 'issue' : r2 < 0.7 ? 'warning' : 'good')
          : (r2 < 0.03 ? 'issue' : r2 < 0.12 ? 'warning' : 'good');
        // Baho: boshlang'ich daraja + trend (o'quvchi yaxshilanyaptimi yoki pasayyaptimi) + biroz o'zgaruvchanlik
        const progress = pastCount > 1 ? lessonIndex / (pastCount - 1) : 0;
        const raw = student.profile.b + student.profile.t * (progress - 0.5) + (r3 - 0.5) * 1.4;
        const graded = attendance !== 'absent' && r3 > 0.12;
        const lessonGrade = graded ? clamp(Math.round(raw), 2, 5) : null;
        const homeworkGrade = attendance !== 'absent' && r3 > 0.2
          ? clamp(Math.round(raw + (r2 - 0.5)), 2, 5)
          : null;
        const conductGrade = attendance === 'absent'
          ? null
          : (discipline === 'issue' ? 2 : discipline === 'warning' ? 3 : 5);
        let note = '';
        if (attendance === 'absent') note = r2 < 0.5 ? 'Kasallik sababli kelmadi' : '';
        else if (discipline === 'issue') note = 'Darsda xalaqit berdi, ota-onasiga xabar berildi';
        else if (discipline === 'warning') note = 'Eslatma berildi';
        else if (lessonGrade === 5 && r2 > 0.6) note = 'Darsda faol qatnashdi';
        else if (attendance === 'late') note = '10 daqiqa kechikdi';

        await client.query(
          `INSERT INTO lesson_journal_entries (lesson_id, student_id, lesson_grade, homework_grade, conduct_grade, attendance, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [lesson.id, student.id, lessonGrade, homeworkGrade, conductGrade, attendance, note],
        );
        counts.journalEntries += 1;
      }
    }
  }
  return counts;
}

// ---------- O'tgan 12 oylik tarix ----------
const MONTHS_UZ = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const FIRST_MALE = ['Sardor', 'Jasur', 'Bobur', 'Otabek', 'Doston', 'Anvar', 'Javohir', 'Akmal', 'Behruz', 'Shahzod', 'Mirzo', 'Ulug‘bek', 'Asadbek', 'Sherzod', 'Bekzod', 'Jahongir', 'Abbos', 'Rustam', 'Farhod', 'Timur'];
const FIRST_FEMALE = ['Dilnoza', 'Madina', 'Aziza', 'Zilola', 'Nigora', 'Feruza', 'Sevara', 'Gulnora', 'Kamola', 'Hilola', 'Munisa', 'Shaxnoza', 'Laylo', 'Charos', 'Muhlisa', 'Ziyoda', 'Anora', 'Mohinur', 'Zarina', 'Malika'];
const SURNAMES = ['Karimov', 'Rahimov', 'Yusupov', 'Qodirov', 'Tursunov', 'Abdullayev', 'Ismoilov', 'Nazarov', 'Xolmatov', 'Sobirov', 'Ergashev', 'Hamidov', 'Normatov', 'Saidov', 'Rustamov', 'Aliyev', 'Mirzayev', 'Davronov', 'Qosimov', 'Tojiboyev'];

// Tugagan (arxiv) guruhlar: `start` — necha oy oldin boshlangan, `months` — davomiyligi,
// `size` — guruhda o'qiganlar, `drop` — test topshirib, guruhga qo'shilmaganlar.
const COHORTS = [
  { subject: 'Matematika', level: 1, tag: 'A1', room: '101-xona', start: 12, months: 5, size: 6, drop: 1 },
  { subject: 'Ingliz tili', level: 1, tag: 'A1', room: '103-xona', start: 12, months: 6, size: 7, drop: 1 },
  { subject: 'Matematika', level: 2, tag: 'B2', room: '102-xona', start: 10, months: 5, size: 6, drop: 1 },
  { subject: 'IELTS', level: 3, tag: 'Pro', room: '101-xona', start: 9, months: 6, size: 5, drop: 1 },
  { subject: 'Fizika', level: 1, tag: 'A1', room: '102-xona', start: 8, months: 4, size: 6, drop: 1 },
  { subject: 'Ingliz tili', level: 2, tag: 'B1', room: '103-xona', start: 7, months: 5, size: 7, drop: 1 },
  { subject: 'Kimyo', level: 1, tag: 'A1', room: '102-xona', start: 6, months: 4, size: 5, drop: 1 },
];

// Eski buyurtmalar (3–11 oy oldin): asosan yetkazilgan va to'langan.
(function addHistoricOrders() {
  const branches = ['Markaz', 'Roziy', 'Chilonzor', 'Yunusobod', 'Sergeli'];
  for (let i = 0; i < 18; i += 1) {
    const branch = branches[i % branches.length];
    const bulk = branch === 'Markaz';
    const picked = [0, 1, 2].slice(0, 1 + (i % 3)).map((k) => BOOKS[(i * 3 + k * 5) % 12].title);
    const items = [...new Set(picked)].map((title) => [title, bulk ? 10 + ((i * 7) % 21) : 1 + (i % 3)]);
    const female = i % 2 === 0;
    const customer = bulk ? '' : `${(female ? FIRST_FEMALE : FIRST_MALE)[(i * 3) % 20]} ${SURNAMES[(i * 5) % 20]}${female ? 'a' : ''}`;
    const cancelled = i % 9 === 8;
    ORDERS.push([
      branch, customer, items,
      cancelled ? 'cancelled' : 'delivered',
      80 + i * 15,
      cancelled ? 0 : i % 5 === 3 ? 0.8 : 1,
      cancelled ? { reason: 'Buyurtma bekor qilindi' } : bulk ? { extra: 'Choraklik partiya' } : {},
    ]);
  }
})();

async function seedHistory(adminId, roomIds) {
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  const used = new Set(STUDENTS.map((student) => student[0]));
  let seq = 0;
  const nextPerson = () => {
    for (;;) {
      const female = seq % 2 === 1;
      const first = (female ? FIRST_FEMALE : FIRST_MALE)[(seq * 7 + Math.floor(seq / 20)) % 20];
      const surname = SURNAMES[(seq * 3 + Math.floor(seq / 7)) % SURNAMES.length];
      seq += 1;
      const name = `${first} ${female ? `${surname}a` : surname}`;
      if (used.has(name)) continue;
      used.add(name);
      return { name, surname, female };
    }
  };

  const counts = { groups: 0, students: 0, payments: 0 };
  for (const [ci, cohort] of COHORTS.entries()) {
    const startDate = new Date(now.getFullYear(), now.getMonth() - cohort.start, 1 + ((ci * 5) % 20));
    const endDate = new Date(startDate.getFullYear(), startDate.getMonth() + cohort.months - 1, startDate.getDate());
    const label = `${MONTHS_UZ[startDate.getMonth()]}–${MONTHS_UZ[endDate.getMonth()]} ${endDate.getFullYear()}`;
    const group = (await client.query(
      `INSERT INTO groups (name, subject, level, capacity, room_id, is_active, created_at, monthly_fee)
       VALUES ($1, $2, $3, 12, $4, false, $5, $6) RETURNING id`,
      [`${cohort.subject} ${cohort.tag} · ${label} · demo`, cohort.subject, cohort.level, roomIds[cohort.room], startDate, MONTHLY_FEE[cohort.subject] ?? 450_000],
    )).rows[0];
    counts.groups += 1;

    const fee = MONTHLY_FEE[cohort.subject] ?? 450_000;
    for (let k = 0; k < cohort.size + cohort.drop; k += 1) {
      const enrolled = k < cohort.size;
      const person = nextPerson();
      const createdAt = enrolled
        ? new Date(startDate.getTime() - (1 + ((k * 2) % 8)) * 86_400_000 - k * 3 * 60_000)
        : new Date(startDate.getTime() - (5 + (k % 10)) * 86_400_000);
      const grade = 5 + ((ci * 3 + k * 2) % 7);
      const score = cohort.level === 1 ? 9 + ((ci * 5 + k * 3) % 10) : cohort.level === 2 ? 19 + ((ci * 5 + k * 3) % 8) : 27 + ((ci * 5 + k * 3) % 4);
      const n = 100 + counts.students;
      const student = (await client.query(
        `INSERT INTO student_intakes
          (full_name, phone1, phone2, birth_date, district, mahalla, street, house_no, school, grade,
           father_name, father_job, father_phone, mother_name, mother_job, mother_phone,
           subjects, medium, goal, source, consent, test_results, status, registered_by, exam_status, created_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,true,$21::jsonb,$22,$23,'completed',$24)
         RETURNING id`,
        [
          person.name, phone('90', n), phone('91', n),
          `${now.getFullYear() - (grade + 6)}-${String((n % 12) + 1).padStart(2, '0')}-${String((n % 27) + 1).padStart(2, '0')}`,
          DISTRICTS[n % DISTRICTS.length], MAHALLAS[n % MAHALLAS.length], STREETS[n % STREETS.length], String((n % 40) + 1),
          SCHOOLS[n % SCHOOLS.length], `${grade}-sinf`,
          `${FATHERS[n % FATHERS.length]} ${person.surname}`, JOBS[n % JOBS.length], phone('93', n),
          `${MOTHERS[n % MOTHERS.length]} ${person.surname}a`, JOBS[(n + 3) % JOBS.length], phone('94', n),
          [cohort.subject], n % 9 === 0 ? 'Rus' : 'O‘zbek', GOALS[n % GOALS.length], SOURCES[n % SOURCES.length],
          JSON.stringify([{ subject: cohort.subject, score, total: 30, reached_level: cohort.level, completed_at: new Date(createdAt.getTime() + 3_600_000).toISOString() }]),
          enrolled ? 'grouped' : 'tested', adminId, createdAt,
        ],
      )).rows[0];
      counts.students += 1;
      if (!enrolled) continue;

      await client.query(`INSERT INTO group_members (group_id, student_id, joined_at) VALUES ($1, $2, $3)`, [group.id, student.id, startDate]);
      // Ba'zi o'quvchilar guruhni muddatidan oldin tark etgan (kamroq oy to'lagan).
      const paidMonths = k % 5 === 4 ? 2 + (k % 2) : cohort.months;
      for (let m = 0; m < paidMonths; m += 1) {
        const paidAt = m === 0 ? new Date(startDate) : new Date(startDate.getFullYear(), startDate.getMonth() + m, 1 + ((k * 5 + m * 3) % 24));
        if (paidAt > now) continue;
        const split = (k + m) % 5 === 0;
        for (const [part, amount] of (split ? [fee / 2, fee / 2] : [fee]).entries()) {
          const date = new Date(paidAt.getTime() + part * 10 * 86_400_000);
          if (date > now) continue;
          await client.query(
            `INSERT INTO payments (student_id, group_id, amount, method, paid_at, note, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [student.id, group.id, amount, METHODS[(ci + k + m + part) % METHODS.length], localIso(date), `Demo: ${cohort.subject} oylik to‘lovi${split ? ` (${part + 1}/2)` : ''}`, adminId],
          );
          counts.payments += 1;
        }
      }
    }
  }
  return counts;
}

/** Saytdan kelgan arizalar: o'tgan yil davomida, holatlari yoshiga qarab (eskilari hal qilingan). */
async function seedApplications() {
  const courses = (await client.query(`SELECT id FROM courses WHERE is_active = true ORDER BY id`)).rows;
  if (!courses.length) return 0;
  const MESSAGES = ['Kurs haqida batafsil ma‘lumot kerak.', 'Dars vaqtlari qanday?', 'Sinov darsi bormi?', 'Farzandim uchun qiziqyapman.', null, null, null];
  const total = 48;
  for (let i = 0; i < total; i += 1) {
    const ago = Math.floor(rand(i, 3) ** 1.4 * 360) + (i < 5 ? 0 : 1); // yaqin oylarda ko'proq
    const r = rand(i, 11);
    const status = ago < 10
      ? (r < 0.6 ? 'new' : 'contacted')
      : ago < 45
        ? (r < 0.25 ? 'new' : r < 0.6 ? 'contacted' : r < 0.85 ? 'accepted' : 'rejected')
        : (r < 0.55 ? 'accepted' : r < 0.8 ? 'rejected' : 'contacted');
    const female = i % 2 === 0;
    const name = `${(female ? FIRST_FEMALE : FIRST_MALE)[(i * 7) % 20]} ${SURNAMES[(i * 11) % 20]}${female ? 'a' : ''}`;
    const message = MESSAGES[i % MESSAGES.length];
    await client.query(
      `INSERT INTO applications (course_id, full_name, phone, type, status, message, created_at)
       VALUES ($1, $2, $3, 'course', $4, $5, $6)`,
      [courses[Math.floor(rand(i, 7) * courses.length)].id, name, phone('90', 700 + i), status, message ? `Demo: ${message}` : null, daysAgo(ago, (i * 37) % 600)],
    );
  }
  return total;
}


const levelOf = (score) => (score <= 18 ? 1 : score <= 26 ? 2 : 3);
const phone = (prefix, n) => `+998 ${prefix} 000 ${String(Math.floor(n / 100) % 100).padStart(2, '0')} ${String(n % 100).padStart(2, '0')}`;
const daysAgo = (days, minutes = 0) => new Date(Date.now() - days * 86_400_000 - minutes * 60_000);
const iso = (date) => date.toISOString().slice(0, 10);

async function clean() {
  // O'quvchilarga demo bo'lmagan to'lov bog'langan bo'lsa, moliya yozuvlariga tegilmaydi.
  const foreign = await client.query(
    `SELECT COUNT(*)::int AS n FROM payments p
     JOIN student_intakes s ON s.id = p.student_id
     WHERE s.phone1 LIKE $1 AND p.note NOT LIKE $2`,
    [DEMO_PHONE, DEMO_NOTE],
  );
  if (foreign.rows[0].n > 0) {
    throw new Error(
      `Demo o'quvchilarga ${foreign.rows[0].n} ta demo bo'lmagan to'lov bog'langan; moliya yozuvlari o'chirilmaydi. Avval ularni o'zingiz hal qiling.`,
    );
  }

  // O'qituvchi moduli: guruhni o'chirish o'quvchilar, dars rejalari va jurnalni ham o'chiradi.
  const schoolGroups = await client.query(`DELETE FROM school_groups WHERE name LIKE $1`, [DEMO_GROUP]);
  const teachers = await client.query(`DELETE FROM users WHERE role = 'teacher' AND email LIKE $1`, [DEMO_EMAIL]);

  const applications = await client.query(`DELETE FROM applications WHERE phone LIKE $1`, [DEMO_PHONE]);

  const bookPayments = await client.query(
    `DELETE FROM book_payments
     WHERE note LIKE $1 OR order_id IN (SELECT id FROM book_orders WHERE note LIKE $1)`,
    [DEMO_NOTE],
  );
  const orders = await client.query(`DELETE FROM book_orders WHERE note LIKE $1`, [DEMO_NOTE]);
  const books = await client.query(
    `DELETE FROM books WHERE description = $1
       AND NOT EXISTS (SELECT 1 FROM book_order_items i WHERE i.book_id = books.id)`,
    [DEMO_BOOK],
  );
  const payments = await client.query(`DELETE FROM payments WHERE note LIKE $1`, [DEMO_NOTE]);
  const expenses = await client.query(`DELETE FROM expenses WHERE note LIKE $1`, [DEMO_NOTE]);
  const students = await client.query(`DELETE FROM student_intakes WHERE phone1 LIKE $1`, [DEMO_PHONE]);
  const groups = await client.query(`DELETE FROM groups WHERE name LIKE $1`, [DEMO_GROUP]);
  const rooms = await client.query(`DELETE FROM rooms WHERE note = 'demo'`);
  return {
    students: students.rowCount,
    groups: groups.rowCount,
    rooms: rooms.rowCount,
    studentPayments: payments.rowCount,
    expenses: expenses.rowCount,
    books: books.rowCount,
    bookOrders: orders.rowCount,
    bookPayments: bookPayments.rowCount,
    schoolGroups: schoolGroups.rowCount,
    teachers: teachers.rowCount,
    applications: applications.rowCount,
  };
}

async function seed() {
  const existing = await client.query(`SELECT COUNT(*)::int AS n FROM student_intakes WHERE phone1 LIKE $1`, [DEMO_PHONE]);
  if (existing.rows[0].n > 0) {
    throw new Error('Demo ma‘lumotlar allaqachon bor. Qayta yaratish uchun: node scripts/seed-demo.mjs --reset');
  }

  const admin = await client.query(`SELECT id FROM users WHERE role = 'superadmin' ORDER BY id LIMIT 1`);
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
      `INSERT INTO groups (name, subject, level, capacity, room_id, monthly_fee) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [group.name, group.subject, group.level, group.capacity, roomIds[group.room], MONTHLY_FEE[group.subject] ?? 450_000],
    );
    groupIds[group.key] = created.rows[0].id;
  }
  const groupFor = (subject, level) => GROUPS.find((g) => g.subject === subject && g.level === level);

  // O'quvchilar
  let n = 0;
  const memberCounts = {};
  const enrolled = []; // to'lov yaratish uchun: { id, createdAt, subject, groupId }
  const tested = [];
  for (const [fullName, grade, subjects, state, scores = {}] of STUDENTS) {
    n += 1;
    // Familiya: "Rahimova" -> otasi "Rahimov", onasi "Rahimova"
    const surname = fullName.split(' ').at(-1);
    const maleSurname = surname.replace(/(ov|ev)a$/, '$1');
    const femaleSurname = /(ov|ev)$/.test(maleSurname) ? `${maleSurname}a` : maleSurname;
    // Imtihon kutayotganlar bugun ro'yxatga olingan (examiner paneli faqat bugungi navbatni ko'rsatadi);
    // guruhdagilar bir necha hafta oldin qo'shilgan (to'lov tarixi mantiqli bo'lishi uchun).
    const createdAt =
      state === 'waiting' ? daysAgo(0, n * 4)
      : state === 'partial' ? daysAgo(1 + (n % 3), n * 17)
      : state === 'tested' ? daysAgo(3 + (n % 6), n * 17)
      : daysAgo(40 + ((n * 17) % 125), n * 17);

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
    const studentId = inserted.rows[0].id;

    if (state === 'grouped') {
      for (const subject of subjects) {
        const group = groupFor(subject, levelOf(scores[subject]));
        if (!group) continue;
        memberCounts[group.key] = (memberCounts[group.key] ?? 0) + 1;
        if (memberCounts[group.key] > group.capacity) throw new Error(`${group.name} sig'imi yetmadi`);
        await client.query(`INSERT INTO group_members (group_id, student_id, joined_at) VALUES ($1, $2, $3)`, [groupIds[group.key], studentId, createdAt]);
        enrolled.push({ id: studentId, createdAt, subject, groupId: groupIds[group.key] });
      }
    } else if (state === 'tested') {
      tested.push({ id: studentId, createdAt, subject: subjects[0] });
    }
  }

  // O'quvchi to'lovlari: guruhdagilar har kalendar oyida to'laydi (qo'shilgan oydan boshlab).
  // Ba'zilari ikki bo'lakda to'laydi, ba'zi oylar o'tkazib yuboriladi (qarz). Barcha sanalar bugundan oshmaydi.
  const now = new Date();
  now.setHours(23, 59, 59, 999);
  let studentPayments = 0;
  const addPayment = async (member, amount, date, method, note, groupId = null) => {
    await client.query(
      `INSERT INTO payments (student_id, group_id, amount, method, paid_at, note, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [member.id, groupId, amount, method, localIso(date), note, adminId],
    );
    studentPayments += 1;
  };
  for (const [index, member] of enrolled.entries()) {
    const fee = MONTHLY_FEE[member.subject] ?? 450_000;
    const joined = member.createdAt;
    const monthsSince = (now.getFullYear() - joined.getFullYear()) * 12 + now.getMonth() - joined.getMonth();
    for (let month = 0; month <= monthsSince; month += 1) {
      if (month > 0 && (index * 7 + month) % 11 === 0) continue; // qarzdor oy
      const monthStart = new Date(joined.getFullYear(), joined.getMonth() + month, 1);
      const isCurrent = monthStart.getFullYear() === now.getFullYear() && monthStart.getMonth() === now.getMonth();
      const day = Math.min(1 + ((index * 5 + month * 3) % 24), isCurrent ? now.getDate() : 28);
      // Birinchi to'lov — ro'yxatdan o'tgan kuni; keyingilari oyning boshqa kunlarida.
      const paidAt = month === 0 ? new Date(joined) : new Date(monthStart.getFullYear(), monthStart.getMonth(), day);
      if (paidAt > now) continue;
      const split = (index + month) % 5 === 0;
      const parts = split ? [fee / 2, fee / 2] : [fee];
      for (const [partIndex, amount] of parts.entries()) {
        const date = new Date(paidAt.getTime() + partIndex * 10 * 86_400_000);
        if (date > now) continue;
        await addPayment(
          member,
          amount,
          date,
          METHODS[(index + month + partIndex) % METHODS.length],
          `Demo: ${member.subject} oylik to‘lovi${split ? ` (${partIndex + 1}/2)` : ''}`,
          member.groupId,
        );
      }
    }
  }
  // Test topshirgan, hali guruhga biriktirilmagan ba'zi o'quvchilar oldindan (avans) to'lagan
  for (const [i, member] of tested.slice(0, 3).entries()) {
    const date = new Date(Math.min(Date.now(), member.createdAt.getTime() + 86_400_000));
    await addPayment(member, [200_000, 300_000, 350_000][i], date, METHODS[i % METHODS.length], 'Demo: oldindan to‘lov (avans)');
  }

  // Xarajatlar: oxirgi 12 oy. Doimiy (ijara, maosh, kommunal) har oy, qolganlari vaqti-vaqti bilan.
  const FIXED_EXPENSES = [
    ['Ijara', 1_500_000, 3],
    ['Maosh', 2_000_000, 10],
    ['Kommunal', 320_000, 15],
  ];
  const EXTRA_EXPENSES = [
    // [turi, summa, necha oy oldin, oy kuni]
    ['Reklama', 400_000, 1, 20],
    ['Reklama', 650_000, 3, 8],
    ['Jihoz', 900_000, 2, 12],
    ['Jihoz', 1_300_000, 5, 6],
    ['Boshqa', 150_000, 0, 2],
    ['Boshqa', 220_000, 4, 18],
    ['Boshqa', 180_000, 6, 11],
    ['Reklama', 500_000, 7, 9],
    ['Jihoz', 1_100_000, 8, 5],
    ['Boshqa', 260_000, 9, 7],
    ['Reklama', 450_000, 10, 14],
    ['Jihoz', 800_000, 11, 20],
    ['Boshqa', 140_000, 11, 3],
  ];
  let expenseCount = 0;
  const addExpense = async (category, amount, back, day) => {
    const spent = new Date(now.getFullYear(), now.getMonth() - back, day);
    if (spent > now) return;
    await client.query(
      `INSERT INTO expenses (category, amount, spent_at, note, created_by) VALUES ($1, $2, $3, $4, $5)`,
      [category, amount, localIso(spent), `Demo xarajat: ${category.toLowerCase()}`, adminId],
    );
    expenseCount += 1;
  };
  for (let back = 0; back < 12; back += 1) {
    // Maosh faol guruhlar soniga bog'liq (arxiv guruhlar o'z davrida, joriy guruhlar oxirgi 6 oyda faol).
    const activeCohorts = COHORTS.filter((c) => back <= c.start && back > c.start - c.months).length;
    const activeGroups = activeCohorts + (back <= 5 ? GROUPS.length : 0);
    for (const [category, amount, day] of FIXED_EXPENSES) {
      await addExpense(category, category === 'Maosh' ? 400_000 + 600_000 * activeGroups : amount, back, day);
    }
  }
  for (const [category, amount, back, day] of EXTRA_EXPENSES) await addExpense(category, amount, back, day);

  // Kitoblar katalogi
  const bookIds = {};
  for (const book of BOOKS) {
    const created = await client.query(
      `INSERT INTO books (title, subject, grade, pages, description, price, category, cover_color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [book.title, book.subject, book.grade, book.pages, DEMO_BOOK, book.price, book.category, book.color],
    );
    bookIds[book.title] = { id: created.rows[0].id, price: book.price };
  }

  // Bosqichlarni nashriyot akkaunti (bo'lsa) qabul qilgan, buyurtmani admin bergan va bekor qilgan.
  const publisher = await client.query(`SELECT id FROM users WHERE role = 'publisher' ORDER BY id LIMIT 1`);
  const publisherId = publisher.rows[0]?.id ?? adminId;
  const nowMs = Date.now();
  const orderBranches = new Set();

  // Kitob buyurtmalari: tarix, narx va to'lovlar jurnali bilan mos
  let bookPaymentCount = 0;
  for (const [index, [branch, customer, items, status, ago, paidShare, extra]] of ORDERS.entries()) {
    const created = daysAgo(ago, 25);
    orderBranches.add(branch);
    const steps = status === 'cancelled' ? ['new', 'cancelled'] : PATH.slice(0, PATH.indexOf(status) + 1);
    const at = (step) => new Date(Math.min(nowMs, created.getTime() + STEP_HOURS[step] * 3_600_000));
    const lastAt = at(steps.at(-1));
    // Narxi belgilanmagan kitoblar jamiga kirmaydi; bunday buyurtmaga to'lov kiritilmaydi.
    const priced = items.every(([title]) => bookIds[title].price !== null);
    const total = items.reduce((sum, [title, qty]) => sum + (bookIds[title].price ?? 0) * qty, 0);
    const paid = priced ? Math.round(total * paidShare) : 0;
    const phoneNo = customer ? phone('90', 600 + index) : '';

    const row = await client.query(
      `INSERT INTO book_orders
        (status, due_date, note, paid_amount, created_by, created_at, updated_at, customer_name, customer_phone, branch)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        status,
        extra.due !== undefined ? localIso(daysAgo(-extra.due)) : null,
        extra.extra ? `Demo buyurtma · ${extra.extra}` : 'Demo buyurtma',
        paid,
        adminId,
        created,
        lastAt,
        customer,
        phoneNo,
        branch,
      ],
    );
    const orderId = row.rows[0].id;

    for (const [title, qty] of items) {
      await client.query(
        `INSERT INTO book_order_items (order_id, book_id, quantity, unit_price) VALUES ($1, $2, $3, $4)`,
        [orderId, bookIds[title].id, qty, bookIds[title].price],
      );
    }
    for (const step of steps) {
      const isOrder = step === 'new' || step === 'cancelled';
      await client.query(
        `INSERT INTO book_order_events (order_id, status, note, user_id, created_at) VALUES ($1, $2, $3, $4, $5)`,
        [orderId, step, step === 'cancelled' ? (extra.reason ?? 'Bekor qilindi') : STEP_NOTES[step], isOrder ? adminId : publisherId, at(step)],
      );
    }
    if (paid > 0) {
      // To'liq to'langanlar ikki bo'lakda (60/40), qisman to'langanlar bitta bo'lakda.
      const parts = paidShare === 1 ? [Math.round(paid * 0.6), paid - Math.round(paid * 0.6)] : [paid];
      for (const [partIndex, amount] of parts.entries()) {
        const date = new Date(Math.min(nowMs, created.getTime() + (1 + partIndex * 5) * 86_400_000));
        await client.query(
          `INSERT INTO book_payments (branch, amount, paid_at, note, order_id, created_by) VALUES ($1, $2, $3, $4, $5, $6)`,
          [branch, amount, localIso(date), `Demo: #${orderId} buyurtma uchun`, orderId, adminId],
        );
        bookPaymentCount += 1;
      }
    }
  }
  // Filiallarning buyurtmaga biriktirilmagan oldindan to'lovlari (nashriyot hisob-kitobida "avans")
  for (const [branch, amount, ago] of [['Chilonzor', 300_000, 2], ['Sergeli', 150_000, 20], ['Roziy', 200_000, 40]]) {
    await client.query(
      `INSERT INTO book_payments (branch, amount, paid_at, note, created_by) VALUES ($1, $2, $3, 'Demo: avans', $4)`,
      [branch, amount, localIso(daysAgo(ago)), adminId],
    );
    bookPaymentCount += 1;
  }

  const history = await seedHistory(adminId, roomIds);
  const applications = await seedApplications();
  const school = await seedSchool(adminId);

  return {
    history,
    applications,
    school,
    students: STUDENTS.length,
    groups: GROUPS.length,
    rooms: ROOMS.length,
    memberCounts,
    studentPayments,
    expenses: expenseCount,
    books: BOOKS.length,
    bookOrders: ORDERS.length,
    bookBranches: orderBranches.size,
    bookPayments: bookPaymentCount,
  };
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
