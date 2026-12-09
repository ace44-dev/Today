import {
  Atom, BookOpen, BookText, Calculator, FileText, FlaskConical, Globe, Landmark, Languages, Laptop, Leaf, ListChecks,
  PencilLine, Puzzle, type LucideIcon,
} from 'lucide-react';

export interface Subject {
  label: string;
  Icon: LucideIcon;
  /** Fan urg‘u rangi (yumshoq kartada ikonka va tus uchun). */
  color: string;
  placeholder: string;
  fileLabel: string;
}

const text = 'Javobingizni shu yerga yozing…';
const solve = 'Yechimingizni bosqichma-bosqich yozing…';
const notebook = 'Daftar rasmini biriktirish';
const generic = 'Rasm yoki PDF biriktirish';

const subjects: Array<{ test: RegExp; subject: Subject }> = [
  { test: /matem|algebra|geometr/i, subject: { label: 'Matematika', Icon: Calculator, color: '#5a6cf0', placeholder: solve, fileLabel: notebook } },
  { test: /ingliz|english|ielts|toefl|cefr/i, subject: { label: 'Ingliz tili', Icon: Languages, color: '#d9548a', placeholder: 'Javobingizni inglizcha yozing…', fileLabel: generic } },
  { test: /rus/i, subject: { label: 'Rus tili', Icon: Languages, color: '#c9564f', placeholder: text, fileLabel: notebook } },
  { test: /ona\s*tili|adabiyot|o['‘’`]qish/i, subject: { label: 'Ona tili', Icon: BookText, color: '#d4832a', placeholder: text, fileLabel: notebook } },
  { test: /fizika/i, subject: { label: 'Fizika', Icon: Atom, color: '#2b9bb3', placeholder: solve, fileLabel: notebook } },
  { test: /kimyo/i, subject: { label: 'Kimyo', Icon: FlaskConical, color: '#8a5cf0', placeholder: solve, fileLabel: notebook } },
  { test: /biolog|tabiat/i, subject: { label: 'Biologiya', Icon: Leaf, color: '#3a9d5d', placeholder: text, fileLabel: generic } },
  { test: /tarix/i, subject: { label: 'Tarix', Icon: Landmark, color: '#b2703a', placeholder: text, fileLabel: generic } },
  { test: /geograf/i, subject: { label: 'Geografiya', Icon: Globe, color: '#2a8fc4', placeholder: text, fileLabel: generic } },
  { test: /informat|kompyuter|dastur/i, subject: { label: 'Informatika', Icon: Laptop, color: '#5a6b80', placeholder: 'Kodingiz yoki javobingizni yozing…', fileLabel: 'Skrinshot yoki fayl biriktirish' } },
];

const fallback: Subject = { label: 'Dars', Icon: BookOpen, color: '#6b6f80', placeholder: text, fileLabel: generic };

/** Guruh nomidan fan aniqlanadi («7-A sinf · Matematika · demo», «Fizika A1 · demo»). */
export function subjectInfo(groupName: string | undefined): Subject {
  const name = groupName ?? '';
  const found = subjects.find((entry) => entry.test.test(name));
  if (found) return found.subject;
  const part = name.split('·').map((item) => item.trim()).find((item) => item && !/sinf|demo/i.test(item));
  return part ? { ...fallback, label: part } : fallback;
}

export interface HomeworkKind { label: string; Icon: LucideIcon }

/** Vazifa matniga qarab turi: test, yodlash, yozma ish, mashq... */
export function homeworkKind(homework: string, hasMaterial: boolean): HomeworkKind {
  const value = homework.toLowerCase();
  if (/test|savol/.test(value)) return { label: 'Test', Icon: ListChecks };
  if (/yodla|lug['‘’`]at|yangi so['‘’`]z/.test(value)) return { label: 'Yodlash', Icon: Puzzle };
  if (/yech|misol|masala|mashq|mustaqil/.test(value)) return { label: 'Mashq', Icon: PencilLine };
  if (/yoz|konspekt|esse|essay|insho|writing|diktant/.test(value)) return { label: 'Yozma ish', Icon: PencilLine };
  if (/o['‘’`]qi|read|matn|tushunmagan/.test(value)) return { label: 'O‘qish', Icon: BookOpen };
  return hasMaterial ? { label: 'Material', Icon: FileText } : { label: 'Vazifa', Icon: FileText };
}
