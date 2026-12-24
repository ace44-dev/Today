/**
 * O'qituvchi yuklagan natijalar va KPI — serverdagi `/teacher-results` API'si.
 * Sertifikat fayli serverga yuklanadi, yozuv bazada saqlanadi.
 *
 * KPI alohida saqlanmaydi: u natijalardan hisoblanadi. Natija qo'shilsa
 * `+ball`, noto'g'ri deb belgilansa `−ball` (bekor qilish) yozuvi hosil bo'ladi.
 */
import { adminApi } from '../services/adminApi';
import { uploadFile, UPLOAD_LIMIT_MB } from '../services/siteApi';

export type ResultTypeId = 'cefr' | 'ielts' | 'toefl' | 'milliy' | 'olimpiada' | 'boshqa';

export const RESULT_TYPES: { id: ResultTypeId; label: string; kpi: number }[] = [
  { id: 'cefr', label: 'CEFR sertifikati', kpi: 10 },
  { id: 'ielts', label: 'IELTS', kpi: 15 },
  { id: 'toefl', label: 'TOEFL', kpi: 15 },
  { id: 'milliy', label: 'Milliy sertifikat', kpi: 12 },
  { id: 'olimpiada', label: 'Olimpiada / tanlov', kpi: 20 },
  { id: 'boshqa', label: 'Boşqa natija', kpi: 3 },
];

export const typeById = (id: ResultTypeId) => RESULT_TYPES.find((type) => type.id === id) ?? RESULT_TYPES[RESULT_TYPES.length - 1];

export type ResultFile = { name: string; url: string };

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

type State = { results: StudentResult[]; warnings: TeacherWarning[]; loaded: boolean };
export type ActionResult = { ok: true } | { ok: false; error: string };

let state: State = { results: [], warnings: [], loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

export const getResultsState = () => state;
export const subscribeResults = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const setState = (results: StudentResult[], warnings: TeacherWarning[]) => {
  state = { results, warnings, loaded: true };
  emit();
};

/** Natijalar va ogohlantirishlarni serverdan qayta oladi. */
export async function refreshResults(): Promise<void> {
  try {
    const data = await adminApi<{ results: StudentResult[]; warnings: TeacherWarning[] }>('/teacher-results');
    setState(data.results, data.warnings);
  } catch {
    /* tarmoq xatosi — oldingi ro'yxat qoladi */
  }
}

const failure = (cause: unknown): ActionResult => ({ ok: false, error: cause instanceof Error ? cause.message : 'Amalni bajarib bölmadi.' });


export type NewResultInput = {
  studentName: string;
  groupName: string;
  typeId: ResultTypeId;
  score: string;
  organization: string;
  certificateNo: string;
  examDate: string;
  note: string;
  file: File | null;
  /** Tugatilgan guruhdagi o'quvchi yozuvi (ism va guruhni server ro'yxatdan oladi). */
  groupResultId?: number;
};

export const RESULT_FILE_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

/** Fayl turi va hajmini yuklashdan oldin tekshiradi (xato matni yoki bo'sh qator). */
export function checkResultFile(file: File): string {
  if (file.type === 'application/pdf') return file.size > UPLOAD_LIMIT_MB.document * 1024 * 1024 ? `PDF hajmi ${UPLOAD_LIMIT_MB.document} MB dan oşmasligi kerak.` : '';
  if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file.size > UPLOAD_LIMIT_MB.image * 1024 * 1024 ? `Rasm hajmi ${UPLOAD_LIMIT_MB.image} MB dan oşmasligi kerak.` : '';
  return 'Faqat JPG, PNG, WEBP rasm yoki PDF fayl yuklaş mumkin.';
}

export async function addResult(input: NewResultInput): Promise<ActionResult> {
  const studentName = input.studentName.trim();
  const score = input.score.trim();
  if (studentName.length < 3) return { ok: false, error: 'Öquvçining ism-familiyasini töliq kiriting.' };
  if (!score) return { ok: false, error: 'Natija (ball yoki daraja)ni kiriting.' };
  if (!input.examDate) return { ok: false, error: 'Natija olingan sanani kiriting.' };
  if (input.examDate > new Date().toISOString().slice(0, 10)) return { ok: false, error: 'Sana kelajakda bölişi mumkin emas.' };
  if (!input.file) return { ok: false, error: 'Natija faylini (sertifikat rasmi yoki PDF) yuklang.' };
  const fileError = checkResultFile(input.file);
  if (fileError) return { ok: false, error: fileError };

  try {
    const uploaded = await uploadFile(input.file.type === 'application/pdf' ? 'document' : 'image', input.file);
    const result = await adminApi<StudentResult>('/teacher-results', {
      method: 'POST',
      body: JSON.stringify({
        studentName, groupName: input.groupName.trim(), typeId: input.typeId, score, organization: input.organization.trim(),
        certificateNo: input.certificateNo.trim(), examDate: input.examDate, note: input.note.trim(),
        fileUrl: uploaded.url, fileName: input.file.name.slice(0, 200),
        ...(input.groupResultId ? { groupResultId: input.groupResultId } : {}),
      }),
    });
    setState([result, ...state.results], state.warnings);
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
}

/** Admin/menejer natijani noto'g'ri deb belgilaydi: KPI bekor qilinadi, o'qituvchiga ogohlantirish yuboriladi. */
export async function flagResult(resultId: string, reason: string): Promise<ActionResult> {
  const text = reason.trim();
  if (text.length < 5) return { ok: false, error: 'Sababni kamida bir neça söz bilan yozing.' };
  try {
    const updated = await adminApi<StudentResult>(`/teacher-results/${resultId}/flag`, { method: 'POST', body: JSON.stringify({ reason: text }) });
    setState(state.results.map((result) => result.id === updated.id ? updated : result), state.warnings);
    await refreshResults(); // ogohlantirish ham yangilanadi
    return { ok: true };
  } catch (cause) {
    return failure(cause);
  }
}

export async function markWarningsRead(teacherId: number): Promise<void> {
  if (!state.warnings.some((warning) => warning.teacherId === teacherId && !warning.read)) return;
  try {
    await adminApi('/teacher-results/warnings/read', { method: 'POST' });
    setState(state.results, state.warnings.map((warning) => warning.teacherId === teacherId ? { ...warning, read: true } : warning));
  } catch {
    /* keyingi yangilanishda qayta o'qiladi */
  }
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
