import { Award, BookOpenText, Calculator, GraduationCap, Headphones, type LucideIcon } from "lucide-react";

/** Muallif panelidagi imtihon sahifalari: har biri bir yoki bir nechta shablon (varaq formati) uchun. */
export type PaperPage = {
  slug: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Shu sahifada ko'rinadigan va yaratiladigan varaq formatlari (shablon id lari). */
  formats: string[];
};

export const PAPER_PAGES: PaperPage[] = [
  { slug: "school", label: "Maktab fanlari", description: "Matematika, Fizika, Kimyo, Biologiya, Tarix, Huquq: variantli va qisqa javobli testlar.", icon: Calculator, formats: ["school-test"] },
  { slug: "humanities", label: "Ona tili va Rus tili", description: "Test va yozma ish. Yozma ish AI bilan baholanadi.", icon: BookOpenText, formats: ["humanities"] },
  { slug: "english", label: "Ingliz tili (CEFR, IELTS)", description: "Listening, Reading, Writing va Speaking bo‘limlari.", icon: Headphones, formats: ["cefr-ielts"] },
  { slug: "sat", label: "SAT", description: "SAT English (Reading and Writing) va SAT Math: ikki modulli imtihonlar.", icon: GraduationCap, formats: ["sat-english", "sat-math"] },
  { slug: "certificate", label: "Milliy sertifikat", description: "Yopiq savollar, qisqa javob va ochiq yechim.", icon: Award, formats: ["national-certificate"] },
];

export const pageBySlug = (slug: string | null | undefined) => PAPER_PAGES.find((page) => page.slug === slug) ?? null;

/** Varaq formatiga mos sahifa (formati yo'q bo'lsa null: faqat «Barcha varaqlar» da ko'rinadi). */
export const pageByFormat = (format: string | null | undefined) => PAPER_PAGES.find((page) => format ? page.formats.includes(format) : false) ?? null;
