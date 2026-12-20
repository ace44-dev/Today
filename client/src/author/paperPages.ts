import { useEffect, useSyncExternalStore } from "react";
import { BookOpenText, Calculator, Dna, FlaskConical, GraduationCap, Headphones, Landmark, Languages, Scale, Shapes, type LucideIcon } from "lucide-react";
import { getPaperSubjects, type PaperSubject, type PaperSubjectKind } from "../services/academicApi";

/**
 * Muallif panelidagi imtihon sahifalari: har fan uchun bitta sahifa. Sahifada faqat shu fan varaqlari bo'ladi
 * va faqat shu fanda o'tkaziladigan formatlar (shablonlar) tanlanadi. Fanlar bazadan keladi (server `exam_subjects`),
 * yangi fan qo'shilsa menyuga o'zi chiqadi.
 */
export type PaperPage = {
  slug: string;
  /** Chap menyudagi nom. */
  label: string;
  /** Varaqlarda saqlanadigan fan nomi. */
  subject: string;
  description: string;
  icon: LucideIcon;
  kind: PaperSubjectKind;
  /** Shu fanda o'tkaziladigan varaq formatlari (shablon id lari). */
  formats: string[];
};

export const KIND_LABEL_OF_SUBJECT: Record<PaperSubjectKind, string> = {
  school: "Maktab fani (test)",
  humanities: "Test + yozma iş",
  language: "Til (4 skill)",
  any: "Hamma formatlar",
};

/** Server `exam-papers/exam-subjects.ts` `formatsForSubject` bilan bir xil qoida. */
export function formatsForSubject(name: string, kind: PaperSubjectKind): string[] {
  if (kind === "school") return ["school-test", "national-certificate", ...(name === "Matematika" ? ["sat-math"] : [])];
  if (kind === "humanities") return ["humanities", "national-certificate"];
  if (kind === "any") return ["school-test", "humanities", "cefr-ielts", "entrance", "national-certificate"];
  return ["cefr-ielts", "entrance", ...(name === "Ingliz tili" ? ["sat-english"] : [])];
}

const ICONS: Record<string, LucideIcon> = {
  matematika: Calculator, kimyo: FlaskConical, biologiya: Dna, tarix: Landmark, huquq: Scale,
  "ona-tili": BookOpenText, "rus-tili": Languages, "ingliz-tili": Headphones, ielts: GraduationCap,
};
const KIND_ICON: Record<PaperSubjectKind, LucideIcon> = { school: Shapes, humanities: BookOpenText, language: Languages, any: Shapes };

const DESCRIPTIONS: Record<PaperSubjectKind, (label: string, formats: string[]) => string> = {
  school: (label, formats) => `${label}: oddiy kurs testi va milliy sertifikat imtihoni${formats.includes("sat-math") ? ", SAT" : ""}.`,
  humanities: () => "Test va yozma iş (yozma iş AI bilan baholanadi), milliy sertifikat.",
  language: (_label, formats) => `Listening, Reading, Writing va Speaking bölimlari${formats.includes("sat-english") ? " va SAT English" : ""}.`,
  any: (label) => `${label}: test, yozma iş, 4 skill va milliy sertifikat shablonlari.`,
};

export function pageFromSubject(row: PaperSubject): PaperPage {
  const formats = formatsForSubject(row.name, row.kind);
  return {
    slug: row.slug, label: row.name, subject: row.name, kind: row.kind, formats,
    icon: ICONS[row.slug] ?? KIND_ICON[row.kind],
    description: DESCRIPTIONS[row.kind](row.name, formats),
  };
}

type Store = { rows: PaperSubject[]; pages: PaperPage[]; ready: boolean; error: string };

let store: Store = { rows: [], pages: [], ready: false, error: "" };
const listeners = new Set<() => void>();
let inflight: Promise<void> | null = null;

const publish = (next: Store) => { store = next; listeners.forEach((fn) => fn()); };

/** Fanlarni serverdan qayta o'qiydi (yangi fan qo'shilgandan keyin ham chaqiriladi). */
export function reloadPaperPages(): Promise<void> {
  inflight ??= getPaperSubjects()
    .then((rows) => publish({ rows, pages: rows.filter((row) => row.isActive).map(pageFromSubject), ready: true, error: "" }))
    .catch((e) => publish({ ...store, ready: true, error: e instanceof Error ? e.message : "Fanlarni yuklab bö‘lmadi." }))
    .finally(() => { inflight = null; });
  return inflight;
}

/** Sahifalar ro'yxati va holati; birinchi chaqiruvda serverdan yuklaydi. */
export function usePaperPages() {
  const snap = useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => store);
  useEffect(() => { if (!store.ready && !inflight) void reloadPaperPages(); }, []);
  return snap;
}

export const pageBySlug = (slug: string | null | undefined) => store.pages.find((page) => page.slug === slug) ?? null;

/** Varaq qaysi fan sahifasiga tegishli (fan va format bo'yicha; mos kelmasa null). */
export const pageOfPaper = (paper: { subject: string; format?: string | null }) =>
  store.pages.find((page) => page.subject === paper.subject && !!paper.format && page.formats.includes(paper.format)) ?? null;

/** Fan nomi bo'yicha sahifa (shablon tanlash uchun). */
export const pageOfSubject = (subject: string) => store.pages.find((page) => page.subject === subject) ?? null;

/** Varaqni tahrirlash manzili: o'z fan sahifasi ichida, shunda chap menyuda shu sahifa faol qoladi. */
export const paperPath = (base: string, paper: { id: number; subject: string; format?: string | null }) => {
  const page = pageOfPaper(paper);
  return page ? `${base}/exams/${page.slug}/${paper.id}` : `${base}/papers/${paper.id}`;
};
