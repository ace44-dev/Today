import { adminApi, adminBlob } from './adminApi';

export type SittingStatus = 'waiting' | 'in_progress' | 'submitted' | 'absent';

export type ExamSitting = {
  id: number;
  studentId: string;
  fullName: string;
  phone: string | null;
  status: SittingStatus;
  score: number | null;
  maxScore: number | null;
  /** `kicked` — to'liq ekrandan 3 marta chiqqani uchun imtihondan chiqarilgan. */
  ended: 'completed' | 'time' | 'kicked' | null;
  /** To'liq ekrandan chiqish ogohlantirishlari soni. */
  violations: number;
  tabletId: number | null;
  startedAt: string | null;
  deadlineAt: string | null;
  submittedAt: string | null;
  /** Yozma (ochiq) javoblari baholanmagan. */
  needsGrading: boolean;
  /** Shu imtihon uchun alohida login va parol (faqat guruh imtihonida; qabulda yo'q). */
  loginCode?: string | null;
  loginPassword?: string | null;
};

export type ExamEventSummary = {
  id: number;
  title: string;
  kind: string;
  subject: string;
  examDate: string;
  timeLimitMin: number | null;
  status: 'open' | 'closed';
  groupId: number;
  groupName: string;
  total: number;
  waiting: number;
  inProgress: number;
  submitted: number;
  absent: number;
  avgPercent: number | null;
  /** Baholanmagan yozma ishlar soni. */
  ungraded: number;
};

export type ExamEvent = Omit<ExamEventSummary, 'total' | 'waiting' | 'inProgress' | 'submitted' | 'absent' | 'avgPercent' | 'ungraded'> & {
  maxScore: number;
  /** Varaqda yozma (ochiq) savol bor: imtihonchi baholashi kerak. */
  hasOpen: boolean;
  sittings: ExamSitting[];
};

export type ExamPaperChoice = { id: number; title: string; kind: string; subject: string; durationMin: number | null; format: string | null; unsupported: string | null };
export type ExamGroupChoice = { id: number; name: string; subject: string; filialId: number; filialName: string; members: number };

/** Tablet uchun varaq: to'g'ri javoblarsiz. */
export type PaperQuestion = { id: number; kind: 'mcq' | 'multi' | 'short' | 'open'; prompt: string; options: string[] | null; points: number; imageUrl?: string | null; /** Speaking: savolning AI ovozi (bo'lmasa faqat matn). */ audioUrl?: string | null; /** Speaking: javob allaqachon yozilgan (sahifa yangilanganda tiklash uchun). */ recorded?: boolean };
export type PaperSection = { id: number; skill: string; title: string; instructions: string; passage: string; audioUrl?: string | null; questions: PaperQuestion[] };
export type SittingPaper = {
  sittingId: number;
  studentName: string;
  title: string;
  subject: string;
  timeLimitMin: number | null;
  remainingSec: number | null;
  /** Kamida ikki til ko'nikmasi bo'lsa: Listening → Reading → Writing → Speaking, har biri o'z vaqti bilan. Aks holda bo'sh. */
  stages: { skill: string; limitSec: number | null }[];
  sections: PaperSection[];
};

/** Shuncha marta to'liq ekrandan chiqsa, o'quvchi imtihondan chiqariladi (server bilan bir xil). */
export const MAX_VIOLATIONS = 3

export const KIND_LABELS: Record<string, string> = { midterm: 'Oraliq', final: 'Yakuniy', mock: 'Mock', other: 'Imtihon' };
export const STATUS_LABELS: Record<SittingStatus, string> = { waiting: 'Kutmoqda', in_progress: 'Testda', submitted: 'Topşirdi', absent: 'Kelmadi' };

const post = <T>(path: string, body?: unknown) => adminApi<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

/** Toshkent vaqti bo'yicha bugungi sana (YYYY-MM-DD). */
export const todayIso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
/** "2026-12-20" → "20 dekabr" (brauzer tiliga bog'liq emas). */
export const dateLabel = (iso: string) => {
  const [, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1] ?? ''}`.trim();
};

export const listExamEvents = (date?: string) => adminApi<ExamEventSummary[]>(`/exam-events${date ? `?date=${date}` : ''}`);
export const getExamEvent = (id: number) => adminApi<ExamEvent>(`/exam-events/${id}`);
export const listExamPapers = () => adminApi<ExamPaperChoice[]>('/exam-events/papers');
export const listExamGroups = () => adminApi<ExamGroupChoice[]>('/exam-events/groups');
/** `paperId` berilmasa varaq guruh fani bo'yicha nashr qilinganlardan tasodifiy tanlanadi (guruhga qaytarilmaydi). */
export const createExamEvent = (input: { paperId?: number; kind?: string; groupId: number; examDate: string; timeLimitMin?: number; force?: boolean }) =>
  post<ExamEvent>('/exam-events', input);
/** IELTS/CEFR qabul imtihoni: abituriyent guruhsiz skill varağiga qöyiladi va bö'ş planşetga jönatiladi. */
export const startEntranceExam = (input: { paperId: number; studentId: string }) =>
  post<{ sittingId: number; tabletId: number }>('/exam-events/entrance', input);
export const closeExamEvent = (id: number) => post<{ ok: boolean }>(`/exam-events/${id}/close`);
export const startSitting = (id: number) => post<{ tabletId: number }>(`/exam-sittings/${id}/start`);
export const cancelSitting = (id: number) => post<{ ok: boolean }>(`/exam-sittings/${id}/cancel`);
export const markSittingAbsent = (id: number) => post<{ ok: boolean }>(`/exam-sittings/${id}/absent`);
export const getSittingPaper = (id: number) => adminApi<SittingPaper>(`/exam-sittings/${id}/paper`);
export const submitSitting = (id: number, answers: Record<string, number | string>) =>
  post<{ saved: boolean; score: number; maxScore: number; ended: 'completed' | 'time' | 'kicked' }>(`/exam-sittings/${id}/submit`, { answers });

/** Imtihonchi: o'quvchining Speaking javobi yozuvi (yopiq fayl, token bilan yuklanadi). */
export const getSpeakingRecording = (sittingId: number, questionId: number) => adminBlob(`/exam-sittings/${sittingId}/speaking/${questionId}/audio`);

/** Speaking: o'quvchi javobining ovoz yozuvi (qayta yuborilsa almashadi). */
export const uploadSpeakingRecording = (sittingId: number, questionId: number, audio: Blob, durationSec: number) => {
  const form = new FormData();
  form.append('durationSec', String(durationSec));
  form.append('file', audio, 'answer');
  return adminApi<{ saved: boolean; questionId: number }>(`/exam-sittings/${sittingId}/speaking/${questionId}`, { method: 'POST', body: form });
};

/** O'quvchi planshetda o'z kodi va paroli bilan kiradi; bugungi imtihoni shu planshetga biriktiriladi. */
export const tabletStudentLogin = (tabletId: number, accessCode: string, password: string) =>
  post<{ sittingId: number; studentName: string }>(`/exam-tablets/${tabletId}/student-login`, { accessCode, password });
/** O'quvchi "Boshlash" bosadi: vaqt shu zahoti hisoblana boshlaydi. */
export const beginSitting = (id: number) => post<{ ok: boolean }>(`/exam-sittings/${id}/begin`);
/** To'liq ekrandan chiqish. Uchinchisida o'quvchi chiqariladi va javoblari topshiriladi. */
export const reportViolation = (id: number, answers: Record<string, number | string>) =>
  post<{ violations: number; kicked: boolean; remaining: number }>(`/exam-sittings/${id}/violation`, { answers });

/** O'quvchi kartasi uchun: topshirilgan imtihonlar. */
export type StudentExamResult = {
  id: number;
  title: string;
  subject: string;
  kind: string;
  examDate: string;
  status: SittingStatus;
  score: number | null;
  maxScore: number | null;
  ended: 'completed' | 'time' | 'kicked' | null;
  violations: number;
  needsGrading: boolean;
};
export const getStudentExamResults = (studentId: string) => adminApi<StudentExamResult[]>(`/exam-students/${studentId}/results`);

/** Imtihonchi baholashi uchun: bitta topshirishdagi yozma javoblar. */
export type SittingAnswerItem = { questionId: number; sectionTitle: string; /** Speaking: planshetda chiqmaydi, imtihonchi o'quvchi bilan gaplashib ball qo'yadi. */ oral: boolean; prompt: string; imageUrl: string | null; points: number; answer: string; words: number; score: number | null; /** Fon rejimda AI bergan taklif (yakuniy emas). */ ai: { score: number | null; comment: string } | null; /** Speaking: o'quvchi ovoz yozgan; `answer` — uning avtomatik matni. */ hasRecording: boolean; transcriptStatus: 'pending' | 'done' | 'failed' | null; /** Yozuv davomiyligi, soniya. */ durationSec: number | null };
export type SittingAnswerSheet = { fullName: string; title: string; score: number | null; maxScore: number | null; needsGrading: boolean; aiStatus: 'pending' | 'done' | 'failed' | null; items: SittingAnswerItem[] };

export const getSittingAnswers = (id: number) => adminApi<SittingAnswerSheet>(`/exam-sittings/${id}/answers`);
/** AI ball taklifi (saqlanmaydi): `score` null bo'lsa AI bu javobni baholay olmagan. */
export type GradeSuggestion = { questionId: number; score: number | null; comment: string };
export const suggestSittingGrades = (id: number) =>
  adminApi<{ suggestions: GradeSuggestion[] }>(`/exam-sittings/${id}/ai-suggest`, { method: 'POST' });
export const gradeSitting = (id: number, scores: Record<string, number>) =>
  adminApi<{ score: number; maxScore: number; needsGrading: boolean }>(`/exam-sittings/${id}/grade`, { method: 'POST', body: JSON.stringify({ scores }) });
