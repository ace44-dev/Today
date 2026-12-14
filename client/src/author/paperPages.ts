import { Atom, BookOpenText, Calculator, Dna, FlaskConical, GraduationCap, Headphones, Landmark, Languages, Scale, type LucideIcon } from "lucide-react";

/**
 * Muallif panelidagi imtihon sahifalari: har fan uchun bitta sahifa. Sahifada faqat shu fan varaqlari bo'ladi
 * va faqat shu fanda o'tkaziladigan formatlar (shablonlar) tanlanadi.
 */
export type PaperPage = {
  slug: string;
  /** Chap menyudagi nom. */
  label: string;
  /** Varaqlarda saqlanadigan fan nomi (server `exam-papers/exam-subjects.ts` bilan bir xil). */
  subject: string;
  description: string;
  icon: LucideIcon;
  /** Shu fanda o'tkaziladigan varaq formatlari (shablon id lari). */
  formats: string[];
};

const school = (slug: string, label: string, subject: string, icon: LucideIcon, extra: string[] = []): PaperPage => ({
  slug, label, subject, icon,
  description: `${label}: oddiy kurs testi va milliy sertifikat imtihoni${extra.length ? ", SAT" : ""}.`,
  formats: ["school-test", "national-certificate", ...extra],
});

export const PAPER_PAGES: PaperPage[] = [
  school("matematika", "Matematika", "Matematika", Calculator, ["sat-math"]),
  school("fizika", "Fizika", "Fizika", Atom),
  school("kimyo", "Kimyo", "Kimyo", FlaskConical),
  school("biologiya", "Biologiya", "Biologiya", Dna),
  school("tarix", "Tarix", "Tarix", Landmark),
  school("huquq", "Huquq", "Huquq", Scale),
  { slug: "ona-tili", label: "Ona tili va adabiyoti", subject: "Ona tili va adabiyoti", icon: BookOpenText, description: "Test va yozma ish (yozma ish AI bilan baholanadi), milliy sertifikat.", formats: ["humanities", "national-certificate"] },
  { slug: "rus-tili", label: "Rus tili va adabiyoti", subject: "Rus tili va adabiyoti", icon: Languages, description: "Test va yozma ish (yozma ish AI bilan baholanadi), milliy sertifikat.", formats: ["humanities", "national-certificate"] },
  { slug: "ingliz-tili", label: "Ingliz tili", subject: "Ingliz tili", icon: Headphones, description: "CEFR (Listening, Reading, Writing, Speaking) va SAT English (Reading and Writing).", formats: ["cefr-ielts", "sat-english"] },
  { slug: "ielts", label: "IELTS", subject: "IELTS", icon: GraduationCap, description: "Listening, Reading, Writing va Speaking bo‘limlari.", formats: ["cefr-ielts"] },
];

export const pageBySlug = (slug: string | null | undefined) => PAPER_PAGES.find((page) => page.slug === slug) ?? null;

/** Varaq qaysi fan sahifasiga tegishli (fan va format bo'yicha; mos kelmasa null). */
export const pageOfPaper = (paper: { subject: string; format?: string | null }) =>
  PAPER_PAGES.find((page) => page.subject === paper.subject && !!paper.format && page.formats.includes(paper.format)) ?? null;

/** Varaqni tahrirlash manzili: o'z fan sahifasi ichida, shunda chap menyuda shu sahifa faol qoladi. */
export const paperPath = (base: string, paper: { id: number; subject: string; format?: string | null }) => {
  const page = pageOfPaper(paper);
  return page ? `${base}/exams/${page.slug}/${paper.id}` : `${base}/papers/${paper.id}`;
};
