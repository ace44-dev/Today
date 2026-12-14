import type { PaperSection, PaperSkill } from "../services/academicApi";
import { newSection } from "./authorUi";

/** Server `exam-papers/exam-subjects.ts` bilan bir xil ro'yxat (server testi kurslar bilan mosligini tekshiradi). */
export const EXAM_SUBJECTS = [
  "Ingliz tili", "IELTS", "Matematika", "Fizika", "Kimyo", "Biologiya", "Tarix", "Huquq",
  "Ona tili va adabiyoti", "Rus tili va adabiyoti", "Turk tili",
] as const;

const SCHOOL_SUBJECTS = ["Matematika", "Fizika", "Kimyo", "Biologiya", "Tarix", "Huquq"] as const;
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
  sections: () => PaperSection[];
};

const section = (skill: PaperSkill, title: string, durationMin: number | null, instructions = ""): PaperSection =>
  ({ ...newSection(skill), title, durationMin, instructions, questions: [] });

const sum = (sections: PaperSection[]) => sections.reduce((n, s) => n + (s.durationMin ?? 0), 0) || null;

function template(id: string, label: string, hint: string, subjects: readonly string[], build: () => PaperSection[]): PaperTemplate {
  return { id, label, hint, subjects, durationMin: sum(build()), sections: build };
}

export const PAPER_TEMPLATES: PaperTemplate[] = [
  template("school-test", "Maktab fani testi", "Variantli va qisqa javobli savollar. Hammasi avtomatik tekshiriladi.", SCHOOL_SUBJECTS, () => [
    section("general", "A bo‘lim. Variantli savollar", 30, "Bitta to‘g‘ri javobni tanlang."),
    section("general", "B bo‘lim. Qisqa javobli savollar", 15, "Javobni yozing."),
  ]),
  template("humanities", "Ona tili / Rus tili", "Test qismi avtomatik, yozma ish esa AI bilan baholanadi (keyingi bosqich).", HUMANITIES_SUBJECTS, () => [
    section("general", "A bo‘lim. Test", 30, "Bitta to‘g‘ri javobni tanlang."),
    section("writing", "B bo‘lim. Yozma ish", 40),
  ]),
  template("national-certificate", "Milliy sertifikat", "Yopiq savollar, qisqa javob va ochiq yechim. Ochiq qism keyingi bosqichda AI yoki imtihonchi tekshiradi.", [...SCHOOL_SUBJECTS, ...HUMANITIES_SUBJECTS], () => [
    section("general", "A bo‘lim. Yopiq savollar", 60, "Bitta to‘g‘ri javobni tanlang."),
    section("general", "B bo‘lim. Qisqa javobli savollar", 30, "Javobni yozing."),
    section("general", "C bo‘lim. Ochiq topshiriqlar", 60),
  ]),
  template("cefr-ielts", "CEFR / IELTS (4 skill)", "Listening, Reading, Writing, Speaking. Listening va Reading avtomatik.", ["Ingliz tili", "IELTS"], () => [
    section("listening", "Listening", 30),
    section("reading", "Reading", 60),
    section("writing", "Writing", 60),
    section("speaking", "Speaking", 15),
  ]),
  template("sat-english", "SAT English (Reading and Writing)", "Ikki modul, har biri 32 daqiqa, variantli savollar.", ["Ingliz tili"], () => [
    section("general", "Module 1", 32, "Bitta to‘g‘ri javobni tanlang."),
    section("general", "Module 2", 32, "Bitta to‘g‘ri javobni tanlang."),
  ]),
  template("sat-math", "SAT Math", "Ikki modul, har biri 35 daqiqa: variantli va son javobli savollar.", ["Matematika"], () => [
    section("general", "Module 1", 35, "Variantni tanlang yoki javobni son bilan yozing."),
    section("general", "Module 2", 35, "Variantni tanlang yoki javobni son bilan yozing."),
  ]),
];

export const templateById = (id: string | null | undefined) => PAPER_TEMPLATES.find((item) => item.id === id) ?? null;
