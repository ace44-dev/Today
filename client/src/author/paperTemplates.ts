import type { PaperSection, PaperSkill } from "../services/academicApi";
import { newQuestion, newSection } from "./authorUi";

/** Server `exam-papers/exam-subjects.ts` bilan bir xil ro'yxat (server testi kurslar bilan mosligini tekshiradi). */
export const EXAM_SUBJECTS = [
  "Ingliz tili", "IELTS", "Matematika", "Kimyo", "Biologiya", "Tarix", "Huquq",
  "Ona tili va adabiyoti", "Rus tili va adabiyoti", "Turk tili",
] as const;

const SCHOOL_SUBJECTS = ["Matematika", "Kimyo", "Biologiya", "Tarix", "Huquq"] as const;
const HUMANITIES_SUBJECTS = ["Ona tili va adabiyoti", "Rus tili va adabiyoti"] as const;

export type PaperTemplate = {
  /** Varaqning `format` qiymati (server `exam-papers/exam-formats.ts` bilan bir xil). */
  id: string;
  label: string;
  /** Muallifga ko'rinadigan qisqa izoh. */
  hint: string;
  /** Shu shablon uchun tanlash mumkin bo'lgan fanlar (bittadan iborat bo'lsa fan qat'iy). */
  subjects: readonly string[];
  /** Umumiy davomiylik (daqiqa), bo'lim davomiyliklari yig'indisiga teng. */
  durationMin: number | null;
  /** Bo'limlar savolsiz yaratiladi, muallif savollarni o'zi qo'shadi. */
  sections: (subject?: string) => PaperSection[];
  /** Fanga qarab umumiy davomiylik (daqiqa); berilmasa `durationMin` olinadi. */
  durationFor?: (subject?: string) => number | null;
};

export const durationOf = (t: PaperTemplate | null, subject?: string): number | null => t?.durationFor?.(subject) ?? t?.durationMin ?? null;

const section = (skill: PaperSkill, title: string, durationMin: number | null, instructions = ""): PaperSection =>
  ({ ...newSection(skill), title, durationMin, instructions, questions: [] });

const sum = (sections: PaperSection[]) => sections.reduce((n, s) => n + (s.durationMin ?? 0), 0) || null;

function template(id: string, label: string, hint: string, subjects: readonly string[], build: (subject?: string) => PaperSection[], durationMin?: number): PaperTemplate {
  return { id, label, hint, subjects, durationMin: durationMin ?? sum(build()), sections: build };
}

/** Skill qismi (Part / Passage / Task): vaqt umumiy davomiylikda turadi, qism ichida emas. */
const part = (skill: PaperSkill, title: string, instructions = ""): PaperSection =>
  ({ ...section(skill, title, null, instructions), questions: skill === "writing" || skill === "speaking" ? [newQuestion("open")] : [] });

/** IELTS Academic: Listening 4 qism, Reading 3 matn, Writing 2 topshiriq, Speaking 3 qism. */
const ieltsParts = (): PaperSection[] => [
  part("listening", "Listening · Part 1 (kundalik suhbat)", "Audio bir marta qöyiladi."),
  part("listening", "Listening · Part 2 (monolog)", "Audio bir marta qöyiladi."),
  part("listening", "Listening · Part 3 (talabalar muhokamasi)", "Audio bir marta qöyiladi."),
  part("listening", "Listening · Part 4 (akademik ma‘ruza)", "Audio bir marta qöyiladi."),
  part("reading", "Reading · Passage 1"),
  part("reading", "Reading · Passage 2"),
  part("reading", "Reading · Passage 3"),
  part("writing", "Writing · Task 1 (grafik yoki diagramma, kamida 150 söz)"),
  part("writing", "Writing · Task 2 (inşo, kamida 250 söz)"),
  part("speaking", "Speaking · Part 1 (tanişuv savollari)"),
  part("speaking", "Speaking · Part 2 (mavzu kartasi)"),
  part("speaking", "Speaking · Part 3 (muhokama)"),
];

/** Savollar soni berilgan bo'lim (Speaking qismlarida har qismning savol soni farq qiladi). */
const partWith = (skill: PaperSkill, title: string, instructions: string, questionCount: number): PaperSection =>
  ({ ...part(skill, title, instructions), questions: Array.from({ length: questionCount }, () => newQuestion("open")) });

/**
 * CEFR Multilevel (milliy sertifikat), ingliz tili:
 * Listening 6 qism (35 savol), Reading 5 qism (35 savol, 60 daq), Writing 3 topshiriq (Task 1.1, 1.2 va Task 2, 60 daq),
 * Speaking 4 bosqich (Part 1.1, 1.2, 2, 3; jami 8 savol). Qismlarning aniq savol soni rasmiy namunadan tekshirilsin.
 */
const cefrParts = (): PaperSection[] => [
  ...[1, 2, 3, 4, 5, 6].map((n) => part("listening", `Listening · Part ${n}`, "Audio bir marta qöyiladi.")),
  ...[1, 2, 3, 4, 5].map((n) => part("reading", `Reading · Part ${n}`)),
  part("writing", "Writing · Task 1.1 (do‘stga norasmiy xat, taxminan 50 söz)", "Qisqa norasmiy xat yozing."),
  part("writing", "Writing · Task 1.2 (rasmiy xat, 120–150 söz)", "Rasmiy uslubda xat yozing."),
  part("writing", "Writing · Task 2 (inşo, 180–200 söz)", "Berilgan mavzu bo‘yiça fikringizni yoriting. Bu topşiriq Writing bahosining katta qismini beradi."),
  partWith("speaking", "Speaking · Part 1.1 (şaxsiy savollar)", "3 ta savol: uy, oila, do‘stlar, qiziqişlar. Tayyorlanış yoq, har javobga 30 soniya.", 3),
  partWith("speaking", "Speaking · Part 1.2 (ikki rasmni solişturiş)", "Ikki rasmni solişturing va mavzu bo‘yiça fikr bildiring. Tayyorlanış yoq. 4-savolga 45 soniya, 5 va 6-savolga 30 soniyadan.", 3),
  partWith("speaking", "Speaking · Part 2 (rasm va uç savol)", "Bitta rasm va bir mavzudagi uç savol, hammasiga birga javob beriladi (rasmni tavsiflaş shart emas). 1 daqiqa tayyorlanış, 2 daqiqa javob.", 1),
  partWith("speaking", "Speaking · Part 3 (qarama-qarşi fikrlar)", "Berilgan fikr uçun «foydasiga» va «qarşi» dalillarni keltirib, muvozanatli javob bering. 1 daqiqa tayyorlanış, 2 daqiqa javob.", 1),
];

/** Koreys tili: TOPIK II (3–6 daraja). Ketma-ketlik: Listening → Writing → Reading, Speaking yo'q (u alohida TOPIK Speaking). */
const topikParts = (): PaperSection[] => [
  part("listening", "Listening · 듣기 (1–50-savol, 60 daq)", "Audio bir marta qöyiladi."),
  part("writing", "Writing · 51-topşiriq (xabar yoki e‘lonni töldiriş, ikkita bölak)", "㉠ va ㉡ o‘rniga mos jumla yozing."),
  part("writing", "Writing · 52-topşiriq (matnni töldiriş, ikkita bölak)", "㉠ va ㉡ o‘rniga mos jumla yozing."),
  part("writing", "Writing · 53-topşiriq (grafik yoki jadvalni tavsiflaş, 200–300 belgi)", "Berilgan ma‘lumotni yozma bayon qiling."),
  part("writing", "Writing · 54-topşiriq (inşo, 600–700 belgi)", "Mavzu bo‘yiça fikringizni asoslab yozing."),
  part("reading", "Reading · 읽기 (1–50-savol, 70 daq)"),
];

/** Nemis tili: Goethe-Zertifikat B1 (Lesen 5, Hören 4, Schreiben 3, Sprechen 3 qism). Boşqa daraja uçun qismlarni o‘zgartiring. */
const goetheParts = (): PaperSection[] => [
  ...[1, 2, 3, 4, 5].map((n) => part("reading", `Lesen · Teil ${n}`)),
  ...[1, 2, 3, 4].map((n) => part("listening", `Hören · Teil ${n}`, "Audio qoidaga ko‘ra bir yoki ikki marta qöyiladi.")),
  part("writing", "Schreiben · Aufgabe 1 (norasmiy xat, taxminan 80 söz)"),
  part("writing", "Schreiben · Aufgabe 2 (forumda fikr bildiriş, taxminan 80 söz)"),
  part("writing", "Schreiben · Aufgabe 3 (rasmiy xat, taxminan 40 söz)"),
  partWith("speaking", "Sprechen · Teil 1 (birgalikda rejalaştiriş)", "Juft bilan suhbat: biror ishni birgalikda rejalaştiring.", 1),
  partWith("speaking", "Sprechen · Teil 2 (mavzuni taqdim etiş)", "Tanlangan mavzuni qisqa taqdim eting.", 1),
  partWith("speaking", "Sprechen · Teil 3 (fikr bildiriş va savol-javob)", "Sherikning taqdimotiga munosabat bildiring va savol bering.", 1),
];

/** Turk tili: Türkçe Dil Yeterlikleri (A1–C1): Dinleme 25 savol, Okuma 40 savol, Yazma 3 topşiriq, Konuşma 3 topşiriq. */
const turkParts = (): PaperSection[] => [
  part("listening", "Listening · Dinleme (1–25-savol, 50 daq)", "Audio bir marta qöyiladi."),
  part("reading", "Reading · Okuma (1–40-savol, 60 daq)"),
  ...[1, 2, 3].map((n) => part("writing", `Writing · Yazma ${n}-topşiriq`)),
  ...[1, 2, 3].map((n) => part("speaking", `Speaking · Konuşma ${n}-topşiriq`)),
];

/** Rus tili (razgovor): faqat og'zaki imtihon. */
const russianSpeakingParts = (): PaperSection[] => [
  part("speaking", "Speaking · Part 1 (savol-javob)"),
  part("speaking", "Speaking · Part 2 (monolog)"),
  part("speaking", "Speaking · Part 3 (muhokama)"),
];

const LANGUAGE_DURATION: Record<string, number> = {
  "Ingliz tili": 175, IELTS: 165, "Koreys tili": 180, "Nemis tili": 180, "Turk tili": 180, "Rus tili (razgovor)": 20,
};

/** Milliy sertifikat: Ona tili va adabiyoti hamda Rus tili va adabiyoti, 45 topşiriq, 180 daqiqa. */
const humanitiesCertificate = (): PaperSection[] => [
  section("general", "1–12-topşiriq: imlo, lug‘at, uslub, grammatika, punktuatsiya (yopiq)", null, "Bitta töğri javobni tanlang."),
  section("general", "13–17-topşiriq: adabiyot nazariyasi va tarixi (yopiq)", null, "Bitta töğri javobni tanlang."),
  section("general", "18–32-topşiriq: o‘qiş savodxonligi (yopiq)", null, "Bitta töğri javobni tanlang."),
  section("general", "33–35-topşiriq: moslaştiriş (yopiq)", null, "Javoblarni moslaştiring."),
  partWith("general", "36–44-topşiriq: til va adabiyot tahlili (oçiq, a va b qism)", "Har topşiriqning a va b qismiga javob yozing.", 9),
  partWith("writing", "45-topşiriq: yozma savodxonlik (inşo)", "Berilgan mavzuda inşo yozing.", 1),
];

/** Milliy sertifikat: Tarix, 45 topşiriq, 90 daqiqa. */
const historyCertificate = (): PaperSection[] => [
  section("general", "1–20-topşiriq: siyosiy tarix (yopiq)", null, "Bitta töğri javobni tanlang."),
  section("general", "21–26-topşiriq: ijtimoiy-iqtisodiy tarix (yopiq)", null, "Bitta töğri javobni tanlang."),
  section("general", "27–32-topşiriq: madaniy tarix (yopiq)", null, "Bitta töğri javobni tanlang."),
  section("general", "33–35-topşiriq: moslaştiriş (yopiq)", null, "Javoblarni moslaştiring."),
  partWith("general", "36–44-topşiriq: siyosiy tarix (oçiq, a va b qism)", "Har topşiriqning a va b qismiga javob yozing.", 9),
  partWith("general", "45-topşiriq: ijtimoiy-iqtisodiy tarix (oçiq, a va b qism)", "a va b qismiga javob yozing.", 1),
];

/** Ingliz tilidan boşqa tillar (Turk, Koreys, Nemis...): har skill ikki-uç qismdan, qismlarni qöşiş yoki olib taşlaş mumkin. */
const languageParts = (): PaperSection[] => [
  ...[1, 2].map((n) => part("listening", `Listening · Part ${n}`, "Audio bir marta qöyiladi.")),
  ...[1, 2].map((n) => part("reading", `Reading · Part ${n}`)),
  part("writing", "Writing · Task 1"),
  ...[1, 2].map((n) => part("speaking", `Speaking · Part ${n}`)),
];

export const PAPER_TEMPLATES: PaperTemplate[] = [
  template("school-test", "Oddiy kurs testi", "Variantli va qisqa javobli savollar. Hammasi avtomatik tekşiriladi.", SCHOOL_SUBJECTS, () => [
    section("general", "A bölim. Variantli savollar", 30, "Bitta töğri javobni tanlang."),
    section("general", "B bölim. Qisqa javobli savollar", 15, "Javobni yozing."),
  ]),
  template("humanities", "Test va yozma iş", "Test qismi avtomatik, yozma iş esa AI bilan baholanadi (keyingi bosqiç).", HUMANITIES_SUBJECTS, () => [
    section("general", "A bölim. Test", 30, "Bitta töğri javobni tanlang."),
    section("writing", "B bölim. Yozma iş", 40),
  ]),
  {
    ...template("national-certificate", "Milliy sertifikat", "Ona tili va Rus tili: 45 topşiriq, 180 daq. Tarix: 45 topşiriq, 90 daq. Boşqa fanlarda umumiy yopiq, qisqa va oçiq bölimlar (rasmiy spetsifikatsiya bo‘yiça o‘zgartiring).", [...SCHOOL_SUBJECTS, ...HUMANITIES_SUBJECTS], (subject) =>
      subject === "Ona tili va adabiyoti" || subject === "Rus tili va adabiyoti" ? humanitiesCertificate()
      : subject === "Tarix" ? historyCertificate()
      : [
        section("general", "A bölim. Yopiq savollar", 60, "Bitta töğri javobni tanlang."),
        section("general", "B bölim. Qisqa javobli savollar", 30, "Javobni yozing."),
        section("general", "C bölim. Oçiq topşiriqlar", 60),
      ]),
    durationFor: (subject) => (subject === "Ona tili va adabiyoti" || subject === "Rus tili va adabiyoti" ? 180 : subject === "Tarix" ? 90 : null),
  },
  {
    ...template("cefr-ielts", "CEFR / IELTS (4 skill)", "Har fan o‘z imtihon tuzilmasi bilan ochiladi: Ingliz tili (CEFR Multilevel), IELTS, Koreys tili (TOPIK II), Nemis tili (Goethe B1), Turk tili, Rus tili (razgovor, faqat og‘zaki). Qismlarni qöşiş yoki olib taşlaş mumkin.", ["Ingliz tili", "IELTS"],
      (subject) => subject === "IELTS" ? ieltsParts() : subject === "Ingliz tili" ? cefrParts()
        : subject === "Koreys tili" ? topikParts() : subject === "Nemis tili" ? goetheParts()
        : subject === "Turk tili" ? turkParts() : subject === "Rus tili (razgovor)" ? russianSpeakingParts() : languageParts(), 165),
    durationFor: (subject) => (subject ? LANGUAGE_DURATION[subject] ?? null : null),
  },
  template("entrance", "Qabul varağı (skill testi)", "Abituriyent darajasini aniqlaş: Listening, Reading va Writing. Imtihonçi uni guruhsiz, bevosita abituriyentga beradi.", ["Ingliz tili", "IELTS"], () => [
    part("listening", "Listening", "Audio bir marta qöyiladi."),
    part("reading", "Reading"),
    part("writing", "Writing"),
  ], 90),
  template("sat-english", "SAT English (Reading and Writing)", "Ikki modul, har biri 32 daqiqa, variantli savollar.", ["Ingliz tili"], () => [
    section("general", "Module 1", 32, "Bitta töğri javobni tanlang."),
    section("general", "Module 2", 32, "Bitta töğri javobni tanlang."),
  ]),
  template("sat-math", "SAT Math", "Ikki modul, har biri 35 daqiqa: variantli va son javobli savollar.", ["Matematika"], () => [
    section("general", "Module 1", 35, "Variantni tanlang yoki javobni son bilan yozing."),
    section("general", "Module 2", 35, "Variantni tanlang yoki javobni son bilan yozing."),
  ]),
];

export const templateById = (id: string | null | undefined) => PAPER_TEMPLATES.find((item) => item.id === id) ?? null;
