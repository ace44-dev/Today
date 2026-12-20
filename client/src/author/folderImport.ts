import type { PaperSkill } from "../services/academicApi";

export type FileRole = "questions" | "key";

export const DOC_FILE = /\.(pdf|docx|txt)$/i;
export const AUDIO_FILE = /\.(mp3|m4a|ogg|wav)$/i;
const KEY_NAME = /(^|[^a-z])(javob(lar)?|answers?|answer[-_ ]?key|key|kalit|cevap(lar)?|antwort(en)?|l[oö]sung(en)?|ответ(ы)?|otvety)([^a-z]|$)/i;

const SKILL_ORDER: PaperSkill[] = ["listening", "reading", "writing", "speaking", "general"];
const SKILL_PATTERNS: Array<[PaperSkill, RegExp]> = [
  ["listening", /listening|eshitish|tinglash/i],
  ["reading", /reading|[oö]['‘’`ʻ]?qish/i],
  ["writing", /writing|yozma|yozish|essay|insho/i],
  ["speaking", /speaking|gapirish|[oö]['‘’`ʻ]?g['‘’`ʻ]?zaki|ogzaki/i],
];

/** "1-varaq/listening/part1.docx" → "1-varaq/listening". */
export const folderOf = (path: string) => path.split("/").slice(0, -1).join("/");

/** Bo'limni eng yaqin papkadan boshlab qidiradi: fayl nomi, keyin ota papka, keyin yuqoridagilar. */
export function guessSkill(path: string): PaperSkill {
  const parts = path.split("/").reverse();
  for (const part of parts) {
    const found = SKILL_PATTERNS.find(([, pattern]) => pattern.test(part));
    if (found) return found[0];
  }
  return "general";
}

export const roleOf = (name: string): FileRole => (KEY_NAME.test(name) ? "key" : "questions");

export const skillRank = (skill: PaperSkill) => SKILL_ORDER.indexOf(skill);

/** IELTS tartibi: Listening, Reading, Writing, Speaking; ichida fayl yo'li bo'yicha (1, 2, 10 to'g'ri tartibda). */
export function compareDocs(a: { skill: PaperSkill; path: string }, b: { skill: PaperSkill; path: string }) {
  return skillRank(a.skill) - skillRank(b.skill) || a.path.localeCompare(b.path, "en", { numeric: true });
}

const norm = (name: string) => name.toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^\p{L}\p{N}]+/gu, "");

type DocRef = { name: string; path: string; skill: PaperSkill; role: FileRole };
type AudioRef = { name: string; path: string };

/**
 * Har savollar fayliga mos audioni topadi (audio indeksi yoki `null`).
 * 1) nomi bir xil (part1.docx ↔ part1.mp3), 2) nomi bir-birining boshlanishi (part1 ↔ part1-audio),
 * 3) Listening papkasida bitta fayl va bitta audio bo'lsa. Bitta audio bitta faylga tegadi;
 * juftlanmagan audio serverda tartib bo'yicha Listening bo'limlariga biriktiriladi.
 */
export function pairAudio(docs: DocRef[], audios: AudioRef[]): Array<number | null> {
  const taken = new Set<number>();
  const result: Array<number | null> = docs.map(() => null);
  const free = (index: number) => !taken.has(index);
  const claim = (docIndex: number, audioIndex: number) => { taken.add(audioIndex); result[docIndex] = audioIndex; };
  const sameFolderFirst = (doc: DocRef, list: number[]) => list.find((i) => folderOf(audios[i].path) === folderOf(doc.path)) ?? list[0];

  docs.forEach((doc, d) => {
    if (doc.role !== "questions") return;
    const exact = audios.map((_, i) => i).filter((i) => free(i) && norm(audios[i].name) === norm(doc.name));
    if (exact.length) claim(d, sameFolderFirst(doc, exact));
  });
  docs.forEach((doc, d) => {
    if (doc.role !== "questions" || result[d] !== null) return;
    const base = norm(doc.name);
    if (base.length < 3) return;
    const near = audios.map((_, i) => i).filter((i) => {
      if (!free(i) || folderOf(audios[i].path) !== folderOf(doc.path)) return false;
      const other = norm(audios[i].name);
      return other.length >= 3 && (other.startsWith(base) || base.startsWith(other));
    });
    if (near.length === 1) claim(d, near[0]);
  });
  docs.forEach((doc, d) => {
    if (doc.role !== "questions" || result[d] !== null || doc.skill !== "listening") return;
    const folder = folderOf(doc.path);
    const siblings = docs.filter((other) => other.role === "questions" && other.skill === "listening" && folderOf(other.path) === folder);
    const local = audios.map((_, i) => i).filter((i) => free(i) && folderOf(audios[i].path) === folder);
    if (siblings.length === 1 && local.length === 1) claim(d, local[0]);
  });
  return result;
}
