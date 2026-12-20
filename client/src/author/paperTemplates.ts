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
};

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

/** CEFR (milliy sertifikat): Listening 6 qism, Reading 5 qism, Writing 2 topshiriq, Speaking 3 qism. Qism sonlarini rasmiy namuna bo'yicha tekshiring. */
const cefrParts = (): PaperSection[] => [
  ...[1, 2, 3, 4, 5, 6].map((n) => part("listening", `Listening · Part ${n}`, "Audio bir marta qöyiladi.")),
  ...[1, 2, 3, 4, 5].map((n) => part("reading", `Reading · Part ${n}`)),
  part("writing", "Writing · Task 1 (xat)"),
  part("writing", "Writing · Task 2 (inşo)"),
  ...[1, 2, 3].map((n) => part("speaking", `Speaking · Part ${n}`)),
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
  template("national-certificate", "Milliy sertifikat", "Yopiq savollar, qisqa javob va oçiq yeçim. Oçiq qism keyingi bosqiçda AI yoki imtihonçi tekşiradi.", [...SCHOOL_SUBJECTS, ...HUMANITIES_SUBJECTS], () => [
    section("general", "A bölim. Yopiq savollar", 60, "Bitta töğri javobni tanlang."),
    section("general", "B bölim. Qisqa javobli savollar", 30, "Javobni yozing."),
    section("general", "C bölim. Oçiq topşiriqlar", 60),
  ]),
  template("cefr-ielts", "CEFR / IELTS (4 skill)", "IELTS fanida: Listening 4, Reading 3, Writing 2, Speaking 3 qism. Ingliz tilida (CEFR): 6, 5, 2, 3 qism. Boşqa tillarda: 2, 2, 1, 2 qism. Qismlarni qöşiş yoki olib taşlaş mumkin.", ["Ingliz tili", "IELTS"],
    (subject) => (subject === "IELTS" ? ieltsParts() : subject === "Ingliz tili" ? cefrParts() : languageParts()), 165),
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
