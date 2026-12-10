import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul (daraja aniqlash) testi: Matematika va Ingliz tili uchun to'liq banklar.
 * Har fan 4 daraja × 10 savol, har savolda 4 ta variant va to'g'ri javob raqami.
 * Eski (variantsiz, 3 darajali) savollar o'chirilmaydi — faolsizlantiriladi.
 */
type Row = [level: number, topic: string, prompt: string, options: [string, string, string, string], correct: number];

const MATH = 'Matematika';
const ENGLISH = 'Ingliz tili';

const MATH_ROWS: Row[] = [
  // 1-daraja (oson)
  [1, 'Arifmetika', '48 + 27 = ?', ['65', '75', '85', '74'], 1],
  [1, 'Arifmetika', '9 × 8 = ?', ['63', '81', '72', '64'], 2],
  [1, 'Kasrlar', '3/4 + 1/4 = ?', ['1', '1/2', '4/8', '3/8'], 0],
  [1, 'Foiz', '120 ning 25 foizi nechaga teng?', ['20', '25', '40', '30'], 3],
  [1, 'Tenglama', '5x = 35 bo‘lsa, x nechaga teng?', ['5', '7', '6', '8'], 1],
  [1, 'Geometriya', 'Tomoni 6 sm bo‘lgan kvadratning perimetri necha sm?', ['12', '18', '24', '36'], 2],
  [1, 'O‘nli kasrlar', '0,5 + 0,25 = ?', ['0,30', '0,55', '0,7', '0,75'], 3],
  [1, 'Sonlar nazariyasi', '20 dan kichik eng katta tub son qaysi?', ['19', '17', '18', '13'], 0],
  [1, 'Arifmetika', '144 : 12 = ?', ['11', '12', '13', '14'], 1],
  [1, 'Geometriya', '8 sm va 5 sm tomonli to‘g‘ri to‘rtburchakning yuzi necha kv. sm?', ['13', '26', '40', '45'], 2],
  // 2-daraja (o'rta)
  [2, 'Tenglama', '2x + 6 = 20 bo‘lsa, x nechaga teng?', ['6', '8', '10', '7'], 3],
  [2, 'Amallar tartibi', '(−3)² + 2·(−4) = ?', ['1', '17', '−1', '−17'], 0],
  [2, 'Sonlar nazariyasi', '36 va 48 ning eng katta umumiy bo‘luvchisi (EKUB) nechaga teng?', ['6', '12', '24', '4'], 1],
  [2, 'Kvadrat ildiz', 'x² = 49 tenglamaning yechimlari qaysi?', ['7', '−7', '±7', '24,5'], 2],
  [2, 'Geometriya', 'Uchburchakning ikki burchagi 50° va 60°. Uchinchi burchagi necha gradus?', ['60°', '80°', '90°', '70°'], 3],
  [2, 'Darajalar', '2³ · 2² = ?', ['32', '10', '64', '12'], 0],
  [2, 'Masala', 'Avtomobil 3 soatda 180 km yurdi. Uning tezligi necha km/soat?', ['50', '60', '90', '540'], 1],
  [2, 'Funksiya', 'y = 2x − 3 funksiyada x = 4 bo‘lsa, y nechaga teng?', ['8', '11', '5', '3'], 2],
  [2, 'Kvadrat ildiz', '√81 + √16 = ?', ['25', '97', '5', '13'], 3],
  [2, 'Foiz', 'Qaysi sonning 15 foizi 45 ga teng?', ['300', '150', '675', '30'], 0],
  // 3-daraja (murakkab)
  [3, 'Kvadrat tenglama', 'x² − 5x + 6 = 0 tenglamaning ildizlari qaysi?', ['1 va 6', '2 va 3', '−2 va −3', '−1 va 6'], 1],
  [3, 'Progressiya', 'Arifmetik progressiyada a₁ = 3, d = 4. a₁₀ nechaga teng?', ['43', '36', '39', '40'], 2],
  [3, 'Trigonometriya', 'sin 30° + cos 60° = ?', ['1/2', '√3/2', '0', '1'], 3],
  [3, 'Logarifm', 'log₂ 32 = ?', ['5', '4', '6', '16'], 0],
  [3, 'Hosila', 'f(x) = x³ − 3x bo‘lsa, f′(1) nechaga teng?', ['3', '0', '−3', '1'], 1],
  [3, 'Geometriya', 'Katetlari 6 va 8 bo‘lgan to‘g‘ri burchakli uchburchakning gipotenuzasi nechaga teng?', ['14', '12', '10', '9'], 2],
  [3, 'Tengsizlik', '2x − 3 < 7 tengsizlikning yechimi qaysi?', ['x > 5', 'x < 2', 'x > 2', 'x < 5'], 3],
  [3, 'Geometriya', 'Radiusi 3 bo‘lgan doiraning yuzi qaysi?', ['9π', '6π', '3π', '18π'], 0],
  [3, 'Vektorlar', 'a = (1; 2) va b = (3; −1) vektorlarning skalyar ko‘paytmasi nechaga teng?', ['5', '1', '3', '0'], 1],
  [3, 'Masala', 'Ketma-ket uchta natural sonning yig‘indisi 48. Eng kichik son qaysi?', ['14', '16', '15', '17'], 2],
  // 4-daraja (oliy)
  [4, 'Integral', '∫ 3x² dx (0 dan 2 gacha) nechaga teng?', ['6', '12', '4', '8'], 3],
  [4, 'Kombinatorika', 'C(6; 2) — 6 tadan 2 tani tanlash usullari soni nechta?', ['15', '12', '30', '20'], 0],
  [4, 'Limit', 'x → 0 da sin x / x ifodaning limiti nechaga teng?', ['0', '1', '∞', 'mavjud emas'], 1],
  [4, 'Modul', '|2x − 1| = 5 tenglamaning ildizlari qaysi?', ['3 va 2', '−3 va 2', '3 va −2', '2,5'], 2],
  [4, 'Progressiya', 'Geometrik progressiyada b₁ = 2, q = 3. Dastlabki 4 hadning yig‘indisi nechaga teng?', ['54', '26', '78', '80'], 3],
  [4, 'Logarifm', 'log₃(x − 1) = 2 tenglamada x nechaga teng?', ['10', '7', '9', '5'], 0],
  [4, 'Ehtimollik', 'Ikkita zar tashlanganda ochkolar yig‘indisi 7 bo‘lish ehtimoli qancha?', ['1/12', '1/6', '7/36', '1/36'], 1],
  [4, 'Hosila', 'f(x) = ln x funksiyaning hosilasi qaysi?', ['x', 'ln x / x', '1/x', 'eˣ'], 2],
  [4, 'Tenglama', 'x⁴ − 5x² + 4 = 0 tenglama nechta haqiqiy ildizga ega?', ['2', '3', '0', '4'], 3],
  [4, 'Stereometriya', 'Konus asosining radiusi 3, balandligi 4. Yasovchisi nechaga teng?', ['5', '7', '6', '√7'], 0],
];

const ENGLISH_ROWS: Row[] = [
  // 1-daraja (A1)
  [1, 'Grammar', 'She ___ a student.', ['am', 'is', 'are', 'be'], 1],
  [1, 'Vocabulary', 'What is the plural of "child"?', ['childs', 'childes', 'children', 'childrens'], 2],
  [1, 'Grammar', 'I ___ breakfast at 7 o’clock every day.', ['have', 'has', 'having', 'haves'], 0],
  [1, 'Vocabulary', 'What is the opposite of "hot"?', ['warm', 'cold', 'cool', 'dry'], 1],
  [1, 'Grammar', '___ you like tea?', ['Does', 'Is', 'Do', 'Are'], 2],
  [1, 'Grammar', 'There ___ two books on the table.', ['is', 'am', 'be', 'are'], 3],
  [1, 'Vocabulary', 'Which of these is a fruit?', ['apple', 'carrot', 'potato', 'onion'], 0],
  [1, 'Grammar', 'My brother ___ football on Sundays.', ['play', 'plays', 'playing', 'are play'], 1],
  [1, 'Grammar', 'How ___ apples are there in the basket?', ['much', 'any', 'many', 'some'], 2],
  [1, 'Vocabulary', 'When do we say "Good morning"?', ['At night', 'At lunch', 'Before bed', 'In the morning'], 3],
  // 2-daraja (A2–B1)
  [2, 'Grammar', 'Yesterday I ___ to the cinema.', ['went', 'go', 'goes', 'gone'], 0],
  [2, 'Grammar', 'She is ___ than her sister.', ['tall', 'taller', 'tallest', 'more tall'], 1],
  [2, 'Grammar', 'I am going to ___ my grandparents this weekend.', ['visiting', 'visited', 'visit', 'visits'], 2],
  [2, 'Grammar', 'If it rains, we ___ at home.', ['stay', 'stayed', 'would stay', 'will stay'], 3],
  [2, 'Grammar', 'He has lived here ___ 2010.', ['since', 'for', 'from', 'during'], 0],
  [2, 'Grammar', 'This is the ___ film I have ever seen.', ['good', 'best', 'better', 'most good'], 1],
  [2, 'Grammar', 'You ___ wear a seat belt. It is the law.', ['can', 'might', 'must', 'would'], 2],
  [2, 'Grammar', 'The letter ___ yesterday.', ['wrote', 'is written', 'has wrote', 'was written'], 3],
  [2, 'Vocabulary', 'Which word means "very tired"?', ['exhausted', 'excited', 'embarrassed', 'enormous'], 0],
  [2, 'Grammar', 'I look forward to ___ you.', ['see', 'seeing', 'saw', 'seen'], 1],
  // 3-daraja (B2)
  [3, 'Grammar', 'If I ___ more time, I would learn another language.', ['have', 'will have', 'had', 'would have'], 2],
  [3, 'Grammar', 'By the time we arrived, the film ___.', ['already started', 'has already started', 'was already start', 'had already started'], 3],
  [3, 'Grammar', 'She suggested ___ a taxi.', ['taking', 'to take', 'take', 'took'], 0],
  [3, 'Grammar', 'He ___ have left already; his coat is not here.', ['should', 'must', 'would', 'ought'], 1],
  [3, 'Vocabulary', 'Which word is a synonym of "reluctant"?', ['willing', 'eager', 'unwilling', 'generous'], 2],
  [3, 'Grammar', 'The house, ___ roof was damaged, was repaired last month.', ['which', 'who', 'that', 'whose'], 3],
  [3, 'Grammar', 'I wish I ___ the answer yesterday.', ['had known', 'knew', 'know', 'would know'], 0],
  [3, 'Idioms', 'What does "break the ice" mean?', ['To damage something frozen', 'To start a conversation in an awkward situation', 'To become very angry', 'To stop talking'], 1],
  [3, 'Grammar', 'Not only ___ late, but he also forgot the documents.', ['he was', 'he is', 'was he', 'is he'], 2],
  [3, 'Grammar', 'Hardly ___ the room when the phone rang.', ['he had entered', 'did he enter', 'he entered', 'had he entered'], 3],
  // 4-daraja (C1)
  [4, 'Grammar', 'Had I known about the delay, I ___ earlier.', ['would have left', 'will leave', 'would leave', 'had left'], 0],
  [4, 'Vocabulary', 'What does "ubiquitous" mean?', ['rare', 'found everywhere', 'dangerous', 'ancient'], 1],
  [4, 'Grammar', 'The committee insisted that he ___ the proposal.', ['withdraws', 'withdrew', 'withdraw', 'will withdraw'], 2],
  [4, 'Grammar', 'Despite ___ hard, he failed the exam.', ['of working', 'he worked', 'to work', 'working'], 3],
  [4, 'Register', 'Which sentence is the most formal?', ['I regret to inform you that your application was unsuccessful.', 'Sorry to tell you, but you did not get it.', 'Bad news, mate — you are out.', 'Guess what happened with your application?'], 0],
  [4, 'Vocabulary', 'Which word is closest in meaning to "mitigate"?', ['worsen', 'lessen', 'ignore', 'delay'], 1],
  [4, 'Grammar', 'Rarely ___ such a talented musician.', ['I have seen', 'I saw', 'have I seen', 'did I seen'], 2],
  [4, 'Grammar', 'It is high time we ___ the problem.', ['solve', 'will solve', 'have solved', 'solved'], 3],
  [4, 'Idioms', 'What does "bite the bullet" mean?', ['To face a difficult situation bravely', 'To eat very quickly', 'To argue loudly', 'To give up'], 0],
  [4, 'Grammar', 'The more you practise, ___ you become.', ['better', 'the better', 'the best', 'the more good'], 1],
];

export class MathEnglishEntrance1800000000000 implements MigrationInterface {
  name = 'MathEnglishEntrance1800000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, rows] of [[MATH, MATH_ROWS], [ENGLISH, ENGLISH_ROWS]] as const) {
      // Eski variantsiz savollar o'chmaydi, faqat testga tushmaydi.
      await queryRunner.query(
        `UPDATE "exam_questions" SET "is_active" = false WHERE "subject" = $1 AND "options" IS NULL`,
        [subject],
      );
      let position = 1000;
      for (const [level, topic, prompt, options, correct] of rows) {
        await queryRunner.query(
          `INSERT INTO "exam_questions" ("subject", "level", "position", "prompt", "answer", "options", "correct_index", "topic", "is_active")
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)`,
          [subject, level, position, prompt, options[correct], JSON.stringify(options), correct, topic],
        );
        position += 1;
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, rows] of [[MATH, MATH_ROWS], [ENGLISH, ENGLISH_ROWS]] as const) {
      await queryRunner.query(`DELETE FROM "exam_questions" WHERE "subject" = $1 AND "prompt" = ANY($2::text[])`, [
        subject,
        rows.map((row) => row[2]),
      ]);
      await queryRunner.query(`UPDATE "exam_questions" SET "is_active" = true WHERE "subject" = $1 AND "options" IS NULL`, [subject]);
    }
  }
}
