import type { MigrationInterface, QueryRunner } from 'typeorm';

type Option = { text: string; flag?: boolean };
type Seed = { key: string; category: 'family' | 'study' | 'character'; prompt: string; options: Option[] };

/**
 * Daraja testidan keyingi so'rovnoma: savollar bazada (tahrirlanadi), javoblar esa har o'quvchida
 * savol matni bilan birga (`psych_snapshot`) saqlanadi — savol keyin o'zgarsa ham natija o'qiladi.
 * `flag: true` — o'qituvchi/menejer e'tiborini talab qiladigan javob (tashxis emas, faqat belgi).
 */
const QUESTIONS: Seed[] = [
  // ---- Oila va uy sharoiti ----
  { key: 'who-lives', category: 'family', prompt: 'Siz uyda kimlar bilan birga yashaysiz?', options: [
    { text: 'Ota-onam ikkalasi bilan' }, { text: 'Faqat onam bilan' }, { text: 'Faqat otam bilan' }, { text: 'Bobo-buvim yoki boshqa qarindoshlarim bilan' } ] },
  { key: 'siblings', category: 'family', prompt: 'Oilada necha farzandsiz (o‘zingiz bilan birga)?', options: [
    { text: 'Yolg‘iz farzandman' }, { text: '2 ta' }, { text: '3–4 ta' }, { text: '5 ta va undan ko‘p' } ] },
  { key: 'home-space', category: 'family', prompt: 'Uyda dars qilish uchun tinch joyingiz bormi?', options: [
    { text: 'Ha, alohida xona yoki burchagim bor' }, { text: 'Umumiy xonada, ba‘zan shovqin bo‘ladi' }, { text: 'Yo‘q, dars qilishga joy topish qiyin', flag: true } ] },
  { key: 'home-calm', category: 'family', prompt: 'Uyingizda odatda muhit qanday?', options: [
    { text: 'Tinch va xotirjam' }, { text: 'Ba‘zan baland ovozda gaplashishadi' }, { text: 'Tez-tez tortishuv yoki janjal bo‘lib turadi', flag: true } ] },
  { key: 'family-support', category: 'family', prompt: 'Uyingizdagilar o‘qishingizga qanchalik e‘tibor beradi?', options: [
    { text: 'Doim qiziqishadi va yordam berishadi' }, { text: 'Ba‘zan so‘rab turishadi' }, { text: 'Deyarli e‘tibor berishmaydi', flag: true } ] },
  { key: 'parents-talk', category: 'family', prompt: 'Ota-onangiz bilan maktab va o‘qish haqida qanchalik tez-tez gaplashasiz?', options: [
    { text: 'Deyarli har kuni' }, { text: 'Haftada bir necha marta' }, { text: 'Kamdan-kam', flag: true }, { text: 'Deyarli gaplashmaymiz', flag: true } ] },
  { key: 'money', category: 'family', prompt: 'Uyingizdagilar sizga o‘qish uchun qancha pul ajrata oladi?', options: [
    { text: 'Kerakli xarajatning hammasini qoplashadi' }, { text: 'Asosiy qismini qoplashadi' }, { text: 'Oz qismini qoplashadi', flag: true }, { text: 'O‘qish xarajatini o‘zim topaman', flag: true } ] },
  { key: 'duties', category: 'family', prompt: 'Uy ishlari yoki ish bilan qancha band bo‘lasiz?', options: [
    { text: 'Deyarli band emasman' }, { text: 'Kuniga 1–2 soat' }, { text: 'Kuniga 3 soatdan ko‘p', flag: true } ] },
  // ---- O'qish sharoiti va odatlari ----
  { key: 'study-hours', category: 'study', prompt: 'Kuniga uy vazifasi va takrorlashga necha soat ajrata olasiz?', options: [
    { text: '1 soatdan kam', flag: true }, { text: '1–2 soat' }, { text: '2–3 soat' }, { text: '3 soatdan ko‘p' } ] },
  { key: 'device', category: 'study', prompt: 'Uyda internet va telefon yoki kompyuter bormi?', options: [
    { text: 'Ha, doimiy internet va qurilma bor' }, { text: 'Faqat telefon bor, internet ba‘zan uzilib turadi' }, { text: 'Internet yo‘q yoki juda zaif', flag: true } ] },
  { key: 'distraction', category: 'study', prompt: 'O‘qishdan sizni eng ko‘p nima chalg‘itadi?', options: [
    { text: 'Telefon va o‘yinlar' }, { text: 'Do‘stlar bilan vaqt o‘tkazish' }, { text: 'Oiladagi ishlar' }, { text: 'Hech narsa chalg‘itmaydi' } ] },
  { key: 'sleep', category: 'study', prompt: 'Kuniga necha soat uxlaysiz?', options: [
    { text: '8 soat va undan ko‘p' }, { text: '6–7 soat' }, { text: '5 soat yoki undan kam', flag: true } ] },
  { key: 'learning-style', category: 'study', prompt: 'Yangi narsani qanday usulda eng yaxshi o‘rganasiz?', options: [
    { text: 'Rasm, jadval va video ko‘rib' }, { text: 'Tushuntirishni eshitib' }, { text: 'O‘zim qilib, mashq bajarib' }, { text: 'Qayta-qayta takrorlab, yozib' } ] },
  // ---- Xarakter va o'zini tutishi ----
  { key: 'shyness', category: 'character', prompt: 'Yangi odamlar yoki sinfdoshlar bilan tanishish sizga qanchalik oson?', options: [
    { text: 'Juda oson, tez do‘stlashaman' }, { text: 'Biroz vaqt kerak bo‘ladi' }, { text: 'Qiyin, uyalib qolaman', flag: true } ] },
  { key: 'mistakes', category: 'character', prompt: 'Darsda xato qilsangiz yoki noto‘g‘ri javob bersangiz, o‘zingizni qanday his qilasiz?', options: [
    { text: 'Xato qilish tabiiy, qayta urinaman' }, { text: 'Biroz xijolat bo‘laman, lekin davom etaman' }, { text: 'Qattiq xijolat bo‘laman, keyin gapirgim kelmaydi', flag: true }, { text: 'Xafa bo‘laman va o‘qishni xohlamay qolaman', flag: true } ] },
  { key: 'focus', category: 'character', prompt: 'Dars paytida diqqatingizni bir joyga to‘play olasizmi?', options: [
    { text: 'Ha, deyarli doim' }, { text: 'Asosan ha, ba‘zan chalg‘iyman' }, { text: 'Tez chalg‘iyman, uzoq o‘tira olmayman', flag: true } ] },
  { key: 'hard-tasks', category: 'character', prompt: 'Qiyin topshiriq chiqib qolsa, nima qilasiz?', options: [
    { text: 'Oxirigacha harakat qilaman' }, { text: 'Bir oz urinib ko‘raman, keyin so‘rayman' }, { text: 'Darrov tashlab qo‘yaman', flag: true } ] },
  { key: 'anger', category: 'character', prompt: 'Jahlingiz chiqqanda o‘zingizni qanday tutasiz?', options: [
    { text: 'Tinchlanib olaman, keyin gaplashaman' }, { text: 'Biroz vaqt kerak bo‘ladi, keyin o‘tib ketadi' }, { text: 'Tez ranjib qolaman, o‘zimni tuta olmayman', flag: true } ] },
  { key: 'friends', category: 'character', prompt: 'Tengdoshlaringiz bilan munosabatingiz qanday?', options: [
    { text: 'Ko‘p do‘stlarim bor' }, { text: 'Bir-ikkita yaqin do‘stim bor' }, { text: 'Do‘stlarim deyarli yo‘q', flag: true } ] },
  { key: 'teasing', category: 'character', prompt: 'Maktabda yoki ko‘chada kimdir sizni xafa qilgan yoki masxara qilganmi?', options: [
    { text: 'Yo‘q' }, { text: 'Ba‘zan bo‘lgan' }, { text: 'Tez-tez bo‘lib turadi', flag: true } ] },
  { key: 'motivation', category: 'character', prompt: 'Bu o‘quv markaziga kelishni kim xohladi?', options: [
    { text: 'O‘zim xohladim' }, { text: 'Ota-onam bilan kelishib qaror qildik' }, { text: 'Ota-onam o‘zi qaror qildi, men xohlamagan edim', flag: true } ] },
  { key: 'confidence', category: 'character', prompt: 'O‘qishda o‘zingizga qanchalik ishonasiz?', options: [
    { text: 'Uddalayman, ishonchim yuqori' }, { text: 'Ba‘zan shubhalanaman' }, { text: 'Ishonchim past, uddalay olmayman deb o‘ylayman', flag: true } ] },
];

export class PsychQuestions1799900000000 implements MigrationInterface {
  name = 'PsychQuestions1799900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "psych_questions" (
        "id" SERIAL PRIMARY KEY,
        "key" varchar(40) NOT NULL UNIQUE,
        "category" varchar(10) NOT NULL CHECK ("category" IN ('family', 'study', 'character')),
        "prompt" text NOT NULL,
        "options" jsonb NOT NULL,
        "position" integer NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE "student_intakes" ADD COLUMN IF NOT EXISTS "psych_snapshot" jsonb;
    `);
    for (const [index, question] of QUESTIONS.entries()) {
      await queryRunner.query(
        `INSERT INTO "psych_questions" ("key", "category", "prompt", "options", "position") VALUES ($1, $2, $3, $4::jsonb, $5)`,
        [question.key, question.category, question.prompt, JSON.stringify(question.options), (index + 1) * 10],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "student_intakes" DROP COLUMN IF EXISTS "psych_snapshot"; DROP TABLE IF EXISTS "psych_questions"`);
  }
}
