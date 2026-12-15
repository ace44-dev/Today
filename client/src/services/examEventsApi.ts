import { adminApi } from './adminApi';

export type SittingStatus = 'waiting' | 'in_progress' | 'submitted' | 'absent';

export type ExamSitting = {
  id: number;
  studentId: string;
  fullName: string;
  phone: string | null;
  status: SittingStatus;
  score: number | null;
  maxScore: number | null;
  ended: 'completed' | 'time' | null;
  tabletId: number | null;
  startedAt: string | null;
  deadlineAt: string | null;
  submittedAt: string | null;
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
};

export type ExamEvent = Omit<ExamEventSummary, 'total' | 'waiting' | 'inProgress' | 'submitted' | 'absent' | 'avgPercent'> & {
  maxScore: number;
  sittings: ExamSitting[];
};

export type ExamPaperChoice = { id: number; title: string; kind: string; subject: string; durationMin: number | null; unsupported: string | null };
export type ExamGroupChoice = { id: number; name: string; subject: string; members: number };

/** Tablet uchun varaq: to'g'ri javoblarsiz. */
export type PaperQuestion = { id: number; kind: 'mcq' | 'multi' | 'short'; prompt: string; options: string[] | null; points: number; imageUrl?: string | null };
export type PaperSection = { id: number; skill: string; title: string; instructions: string; passage: string; audioUrl?: string | null; questions: PaperQuestion[] };
export type SittingPaper = {
  sittingId: number;
  studentName: string;
  title: string;
  subject: string;
  timeLimitMin: number | null;
  remainingSec: number | null;
  sections: PaperSection[];
};

export const KIND_LABELS: Record<string, string> = { midterm: 'Oraliq', final: 'Yakuniy', mock: 'Mock', other: 'Imtihon' };
export const STATUS_LABELS: Record<SittingStatus, string> = { waiting: 'Kutmoqda', in_progress: 'Testda', submitted: 'Topshirdi', absent: 'Kelmadi' };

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
export const createExamEvent = (input: { paperId: number; groupId: number; examDate: string; timeLimitMin?: number; force?: boolean }) =>
  post<ExamEvent>('/exam-events', input);
export const closeExamEvent = (id: number) => post<{ ok: boolean }>(`/exam-events/${id}/close`);
export const startSitting = (id: number) => post<{ tabletId: number }>(`/exam-sittings/${id}/start`);
export const cancelSitting = (id: number) => post<{ ok: boolean }>(`/exam-sittings/${id}/cancel`);
export const markSittingAbsent = (id: number) => post<{ ok: boolean }>(`/exam-sittings/${id}/absent`);
export const getSittingPaper = (id: number) => adminApi<SittingPaper>(`/exam-sittings/${id}/paper`);
export const submitSitting = (id: number, answers: Record<string, number | string>) =>
  post<{ saved: boolean; score: number; maxScore: number; ended: 'completed' | 'time' }>(`/exam-sittings/${id}/submit`, { answers });
