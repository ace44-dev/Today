/**
 * Xodim fan imtihoni natijasidan daraja: har fan o'z tizimida (CEFR, IELTS band, TOPIK, Goethe, milliy sertifikat).
 * Chegaralar rasmiy jadvallarga asoslangan, lekin yozma va og'zaki qismlar qo'lda baholangani uchun natija taxminiy.
 */
export type ExamLevel = {
  /** Qisqa daraja nomi: "B2", "6.5", "4-daraja", "B1 · Gut", "A". */
  level: string;
  /** Qaysi tizim bo'yicha: "CEFR (milliy sertifikat)", "IELTS band" ... */
  scale: string;
  /** Tizim balli: "58 / 75". */
  points: string;
};

const percent = (score: number, max: number) => (max > 0 ? Math.min(100, Math.max(0, (score / max) * 100)) : 0);

/** IELTS Listening/Reading (40 ta savol) xom ball → band. */
const IELTS_BANDS: [number, string][] = [
  [39, '9'], [37, '8.5'], [35, '8'], [32, '7.5'], [30, '7'], [26, '6.5'], [23, '6'], [18, '5.5'],
  [16, '5'], [13, '4.5'], [10, '4'], [8, '3.5'], [6, '3'], [4, '2.5'],
];

const NATIONAL_SUBJECTS = new Set(['Matematika', 'Kimyo', 'Biologiya', 'Tarix', 'Huquq', 'Ona tili va adabiyoti', 'Rus tili va adabiyoti']);

/** Umumiy CEFR chegaralari: faqat o'z ball jadvali yo'q tillar (Turk, Rus razgovor va yangi qo'shilganlar) uchun. */
function genericCefr(pct: number): string {
  if (pct >= 85) return 'C1';
  if (pct >= 70) return 'B2';
  if (pct >= 55) return 'B1';
  if (pct >= 40) return 'A2';
  if (pct >= 25) return 'A1';
  return 'A1 dan past';
}

export function examLevel(subject: string, score: number, max: number): ExamLevel | null {
  if (!(max > 0) || !(score >= 0)) return null;
  const pct = percent(score, max);
  if (subject === 'Ingliz tili') {
    const pts = Math.round(pct * 0.75);
    return { level: pts >= 65 ? 'C1' : pts >= 51 ? 'B2' : pts >= 38 ? 'B1' : 'B1 dan past', scale: 'CEFR (milliy sertifikat)', points: `${pts} / 75` };
  }
  if (subject === 'IELTS') {
    const raw = Math.round(pct * 0.4);
    const band = IELTS_BANDS.find(([min]) => raw >= min)?.[1] ?? '2';
    return { level: band, scale: 'IELTS band (taxminiy)', points: `${raw} / 40` };
  }
  if (subject === 'Koreys tili') {
    const pts = Math.round(pct * 3);
    return { level: pts >= 230 ? '6-daraja' : pts >= 190 ? '5-daraja' : pts >= 150 ? '4-daraja' : pts >= 120 ? '3-daraja' : 'Daraja berilmaydi', scale: 'TOPIK II', points: `${pts} / 300` };
  }
  if (subject === 'Nemis tili') {
    const grade = pct >= 90 ? 'Sehr gut' : pct >= 80 ? 'Gut' : pct >= 70 ? 'Befriedigend' : pct >= 60 ? 'Bestanden' : null;
    return { level: grade ? `B1 · ${grade}` : 'Nicht bestanden', scale: 'Goethe-Zertifikat B1', points: `${Math.round(pct)} %` };
  }
  if (NATIONAL_SUBJECTS.has(subject)) {
    const pts = Math.round(pct * 0.75 * 10) / 10;
    const grade = pts >= 70 ? 'A+' : pts >= 65 ? 'A' : pts >= 60 ? 'B+' : pts >= 55 ? 'B' : pts >= 50 ? 'C+' : pts >= 46 ? 'C' : 'Sertifikat berilmaydi';
    return { level: grade, scale: 'Milliy sertifikat', points: `${pts} / 75` };
  }
  return { level: genericCefr(pct), scale: 'CEFR (umumiy)', points: `${Math.round(pct)} %` };
}
