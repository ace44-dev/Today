/**
 * O'quvchi natijalari va o'qituvchi KPI'si — namuna (mock) saqlash.
 * Backend tayyor bo'lguncha ma'lumot brauzer `localStorage`ida turadi.
 * API ulanganda faqat shu fayl almashtiriladi, sahifalar o'zgarmaydi.
 *
 * KPI alohida saqlanmaydi: u natijalardan hisoblanadi. Natija qo'shilsa
 * `+ball`, noto'g'ri deb belgilansa `−ball` (bekor qilish) yozuvi hosil bo'ladi.
 */

export type ResultTypeId = 'cefr' | 'ielts' | 'toefl' | 'milliy' | 'olimpiada' | 'boshqa';

export const RESULT_TYPES: { id: ResultTypeId; label: string; kpi: number }[] = [
  { id: 'cefr', label: 'CEFR sertifikati', kpi: 10 },
  { id: 'ielts', label: 'IELTS', kpi: 15 },
  { id: 'toefl', label: 'TOEFL', kpi: 15 },
  { id: 'milliy', label: 'Milliy sertifikat', kpi: 12 },
  { id: 'olimpiada', label: 'Olimpiada / tanlov', kpi: 20 },
  { id: 'boshqa', label: 'Boshqa natija', kpi: 3 },
];

export const typeById = (id: ResultTypeId) => RESULT_TYPES.find((type) => type.id === id) ?? RESULT_TYPES[RESULT_TYPES.length - 1];

export type ResultFile = { name: string; mime: string; size: number; dataUrl: string };

export type StudentResult = {
  id: string;
  teacherId: number;
  teacherName: string;
  studentName: string;
  groupName: string;
  typeId: ResultTypeId;
  score: string;
  organization: string;
  certificateNo: string;
  examDate: string; // YYYY-MM-DD
  note: string;
  file: ResultFile | null;
  kpi: number;
  createdAt: string;
  flag: { reason: string; by: string; at: string } | null;
};

export type TeacherWarning = {
  id: string;
  teacherId: number;
  resultId: string;
  message: string;
  createdAt: string;
  read: boolean;
};

export type KpiEntry = {
  id: string;
  resultId: string;
  teacherId: number;
  points: number;
  kind: 'earn' | 'revoke';
  /** Guruhlash uchun: natija turi yoki "Tadbirlar". */
  source: string;
  title: string;
  detail: string;
  at: string;
};

type State = { results: StudentResult[]; warnings: TeacherWarning[] };
export type ActionResult = { ok: true } | { ok: false; error: string };

const STORAGE_KEY = 'today_results_mock_v1';
export const MAX_FILE_BYTES = 1_500_000;

function load(): State {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as State;
      if (Array.isArray(parsed.results) && Array.isArray(parsed.warnings)) return parsed;
    }
  } catch { /* buzilgan yozuv — bo'sh holatdan boshlaymiz */ }
  return { results: [], warnings: [] };
}

let state: State = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  // Boshqa oyna (masalan, admin) o'zgartirsa — shu oynada ham yangilanadi.
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    state = load();
    emit();
  });
}

export const getResultsState = () => state;
export const subscribeResults = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function persist(next: State): ActionResult {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return { ok: false, error: 'Brauzer xotirasi to‘ldi. Kichikroq fayl yuklang yoki eski natijalarni o‘chiring.' };
  }
  state = next;
  emit();
  return { ok: true };
}

const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const norm = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

export type NewResultInput = {
  teacherId: number;
  teacherName: string;
  studentName: string;
  groupName: string;
  typeId: ResultTypeId;
  score: string;
  organization: string;
  certificateNo: string;
  examDate: string;
  note: string;
  file: ResultFile | null;
};

export function addResult(input: NewResultInput): ActionResult {
  const studentName = input.studentName.trim();
  const score = input.score.trim();
  if (studentName.length < 3) return { ok: false, error: 'O‘quvchining ism-familiyasini to‘liq kiriting.' };
  if (!score) return { ok: false, error: 'Natija (ball yoki daraja)ni kiriting.' };
  if (!input.examDate) return { ok: false, error: 'Natija olingan sanani kiriting.' };
  if (input.examDate > new Date().toISOString().slice(0, 10)) return { ok: false, error: 'Sana kelajakda bo‘lishi mumkin emas.' };
  if (!input.file) return { ok: false, error: 'Natija faylini (sertifikat rasmi yoki PDF) yuklang.' };

  const certificateNo = input.certificateNo.trim();
  const duplicate = state.results.find((result) => !result.flag && (
    (certificateNo && norm(result.certificateNo) === norm(certificateNo) && result.typeId === input.typeId)
    || (norm(result.studentName) === norm(studentName) && result.typeId === input.typeId && result.examDate === input.examDate)
  ));
  if (duplicate) return { ok: false, error: 'Bu natija avval kiritilgan (sertifikat raqami yoki o‘quvchi/tur/sana mos keldi).' };

  const result: StudentResult = {
    id: newId('res'),
    teacherId: input.teacherId,
    teacherName: input.teacherName,
    studentName,
    groupName: input.groupName.trim(),
    typeId: input.typeId,
    score,
    organization: input.organization.trim(),
    certificateNo,
    examDate: input.examDate,
    note: input.note.trim(),
    file: input.file,
    kpi: typeById(input.typeId).kpi,
    createdAt: new Date().toISOString(),
    flag: null,
  };
  return persist({ ...state, results: [result, ...state.results] });
}

/** Admin/menejer natijani noto'g'ri deb belgilaydi: KPI bekor qilinadi, o'qituvchiga ogohlantirish yuboriladi. */
export function flagResult(resultId: string, reason: string, by: string): ActionResult {
  const text = reason.trim();
  if (text.length < 5) return { ok: false, error: 'Sababni kamida bir necha so‘z bilan yozing.' };
  const target = state.results.find((result) => result.id === resultId);
  if (!target) return { ok: false, error: 'Natija topilmadi.' };
  if (target.flag) return { ok: false, error: 'Bu natija allaqachon noto‘g‘ri deb belgilangan.' };
  const at = new Date().toISOString();
  const warning: TeacherWarning = {
    id: newId('warn'),
    teacherId: target.teacherId,
    resultId,
    message: `“${target.studentName}” (${typeById(target.typeId).label}) natijasi noto‘g‘ri deb topildi. Sabab: ${text}. ${target.kpi} KPI bekor qilindi.`,
    createdAt: at,
    read: false,
  };
  return persist({
    results: state.results.map((result) => result.id === resultId ? { ...result, flag: { reason: text, by, at } } : result),
    warnings: [warning, ...state.warnings],
  });
}

export function markWarningsRead(teacherId: number): void {
  if (!state.warnings.some((warning) => warning.teacherId === teacherId && !warning.read)) return;
  persist({ ...state, warnings: state.warnings.map((warning) => warning.teacherId === teacherId ? { ...warning, read: true } : warning) });
}

/** KPI daftari: har natija uchun "+ball", noto'g'ri deb topilsa qo'shimcha "−ball". */
export function kpiLedger(results: StudentResult[], teacherId: number): KpiEntry[] {
  const entries: KpiEntry[] = [];
  for (const result of results) {
    if (result.teacherId !== teacherId) continue;
    const type = typeById(result.typeId);
    const detail = `${result.studentName} · ${result.score}`;
    entries.push({ id: `${result.id}-earn`, resultId: result.id, teacherId, points: result.kpi, kind: 'earn', source: type.label, title: type.label, detail, at: result.createdAt });
    if (result.flag) {
      entries.push({ id: `${result.id}-revoke`, resultId: result.id, teacherId, points: -result.kpi, kind: 'revoke', source: type.label, title: `${type.label} — bekor qilindi`, detail: result.flag.reason, at: result.flag.at });
    }
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at));
}

export const monthKey = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};
export const currentMonthKey = () => monthKey(new Date().toISOString());

export function readFileAsResult(file: File): Promise<ResultFile> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('Fayl hajmi 1,5 MB dan oshmasligi kerak.'));
      return;
    }
    if (!/^(image\/|application\/pdf)/.test(file.type)) {
      reject(new Error('Faqat rasm yoki PDF fayl yuklash mumkin.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Faylni o‘qib bo‘lmadi.'));
    reader.onload = () => resolve({ name: file.name, mime: file.type, size: file.size, dataUrl: String(reader.result) });
    reader.readAsDataURL(file);
  });
}
