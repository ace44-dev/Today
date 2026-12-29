const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export type HrEmployee = { id: number; fullName: string; positionName: string; filialName: string };
export type HrLogin =
  | { linked: false; message: string }
  | { linked: true; token: string; employee: HrEmployee; manager: { role: string; accessToken: string } | null; account?: { userId: number; role: string; accessToken: string } | null };

export type HrToday = { checkInAt: string | null; checkOutAt: string | null; lateMin: number; earlyLeaveMin: number; flags: string[]; reviewStatus: string;
  breakOutAt?: string | null; breakInAt?: string | null; breakLateMin?: number; permitMin?: number };
export type HrMe = {
  id: number; fullName: string; filialName: string | null; positionName: string | null;
  shiftName: string | null; startTime: string | null; endTime: string | null; graceMin: number | null; workDays: number[] | null;
  breakStart?: string | null; breakEnd?: string | null;
  hasFace: boolean; geoReady: boolean; radiusM: number | null; date: string; serverTime: string; isWorkDay: boolean | null;
  today: HrToday | null; state: 'ready' | 'working' | 'done';
  probation: { round: number; days: number; dailyPay: number; startDate: string; paidDays: number; earned: number } | null;
};
export type HrMonthDay = { date: string; checkInAt: string | null; checkOutAt: string | null; lateMin: number; earlyLeaveMin: number; workedMin: number; flags: string[]; reviewStatus: string };
export type HrMonth = {
  month: string; today: string; since: string; days: HrMonthDay[];
  summary: { plannedDays: number; presentDays: number; lateDays: number; absentDays: number; lateMinutes: number; workedMinutes: number };
};
export type HrMarkResult = { checkInAt?: string; checkOutAt?: string; lateMin?: number; earlyLeaveMin?: number; workedMin?: number; flags: string[] };

export type DayStatus = 'working' | 'done' | 'late' | 'absent' | 'upcoming' | 'off' | 'leave' | 'rejected';
export type MgItem = {
  id: number; fullName: string; filialName: string | null; positionName: string | null; dayStatus: DayStatus;
  startTime: string | null; endTime: string | null; attendanceId: number | null; checkInAt: string | null; checkOutAt: string | null;
  lateMin: number | null; earlyLeaveMin: number | null; flags: string[]; suspicious: boolean; reviewStatus: string | null; reviewNote: string | null;
  checkInDistM: number | null; checkInPhoto: string | null; checkOutPhoto: string | null;
};
export type MgDay = { date: string; isToday: boolean; summary: Record<string, number>; items: MgItem[] };

async function request<T>(path: string, token: string, init: RequestInit = {}, extra: Record<string, string> = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...extra, ...(init.headers ?? {}) } });
  const payload = await response.json().catch(() => ({})) as T & { message?: string | string[] };
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    const error = new Error(message || 'So‘rov bajarilmadi.') as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function hrLogin(initData: string): Promise<HrLogin> {
  const response = await fetch(`${API_URL}/telegram/hr/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData }),
  });
  const payload = await response.json().catch(() => ({})) as HrLogin & { message?: string | string[] };
  if (!response.ok) {
    const message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    throw new Error(message || 'Telegram orqali kirib bölmadi.');
  }
  return payload;
}

export const hrMe = (token: string) => request<HrMe>('/hr/me', token);
export const hrMonth = (token: string, month: string) => request<HrMonth>(`/hr/me/month?month=${month}`, token);

export function hrMark(token: string, kind: 'check-in' | 'check-out', photo: Blob, coords: { lat: number; lng: number; accuracy?: number } | null) {
  const form = new FormData();
  if (coords) { form.append('lat', String(coords.lat)); form.append('lng', String(coords.lng)); if (coords.accuracy != null) form.append('accuracy', String(Math.round(coords.accuracy))); }
  form.append('photo', photo, 'selfie.jpg');
  return request<HrMarkResult>(`/hr/me/${kind}`, token, { method: 'POST', body: form });
}

/** Tanaffus: selfisiz, faqat joylashuv yuboriladi. */
export const hrBreak = (token: string, action: 'out' | 'in', coords: { lat: number; lng: number; accuracy?: number } | null) =>
  request<{ action: 'out' | 'in'; at: string; breakEnd: string; breakLateMin: number }>(`/hr/me/break-${action}`, token, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(coords ? { lat: coords.lat, lng: coords.lng, accuracy: coords.accuracy != null ? Math.round(coords.accuracy) : undefined } : {}),
  });

/** O'zi ro'yxatdan o'tish: jonli tekshiruvdan keyin olingan 1–3 kadr. */
export function hrRegisterFace(token: string, photos: Blob[]) {
  const form = new FormData();
  photos.forEach((photo, i) => form.append('photos', photo, `face-${i + 1}.jpg`));
  return request<{ ok: boolean }>('/hr/me/face', token, { method: 'POST', body: form });
}

const managerHeaders = { 'X-Filial': 'all' };
export const mgDay = (token: string, date: string) => request<MgDay>(`/hr/attendance/day?date=${date}`, token, {}, managerHeaders);
export const mgReview = (token: string, id: number, status: 'ok' | 'rejected', note?: string) =>
  request<{ id: number }>(`/hr/attendance/${id}/review`, token, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, note }),
  }, managerHeaders);

/** Selfi himoyalangan, shuning uchun `<img src>` o'rniga token bilan olib, vaqtinchalik manzilga aylantiramiz. */
export async function mgSelfieUrl(token: string, id: number, kind: 'in' | 'out'): Promise<string> {
  const response = await fetch(`${API_URL}/hr/attendance/${id}/photo/${kind}`, { headers: { Authorization: `Bearer ${token}`, ...managerHeaders } });
  if (!response.ok) throw new Error('Selfi topilmadi');
  return URL.createObjectURL(await response.blob());
}

export type HrTestKind = 'probation' | 'periodic' | 'assigned' | 'guide';
export type HrTestDue = {
  hasBank: boolean; probationFinal: boolean; periodic: boolean;
  /** Imtihonchi yoki HR tayinlagan aniq imtihon. */
  assigned: { id: number; paperTitle: string; durationMin: number | null } | null;
  /** Yozma javoblari baholanishini kutayotgan test bor. */
  grading: boolean;
  inProgress: { id: number; kind: HrTestKind } | null;
  last: { kind: HrTestKind; percent: number; level: string | null; passed: boolean; date: string } | null;
};
export type HrTestStart = { id: number; kind: HrTestKind; paperTitle: string | null; durationMin: number | null; elapsedSec: number; items: Array<{ text: string; options: string[]; level: string | null; imageUrl: string | null; kind: 'mcq' | 'short' | 'open' }> };
export type HrTestMistake = { text: string; yourAnswer: string | null; correctAnswer: string; explanation: string | null };
export type HrTestResult = { id: number; status: 'done' | 'grading'; correct: number; total: number; open: number; percent: number | null; level: string | null; passed: boolean | null; passPercent: number; mistakes: HrTestMistake[] };

const json = { 'Content-Type': 'application/json' };
/* ---------------- Fan va til imtihonlari (savol tuzuvchi varaqlari) ---------------- */
export type HrExamItem = { id: number; status: 'pending' | 'started' | 'done' | 'missed'; title: string; subject: string; durationMin: number | null; startsAt: string | null; endsAt: string | null; place: string | null; attemptId: number | null; attemptStatus: 'in_progress' | 'submitted' | null; score: number | null; maxScore: number | null; needsGrading: boolean | null; level: { level: string; scale: string; points: string } | null };
export type HrPracticeExam = { id: number; title: string; subject: string; durationMin: number | null; skills: string[]; tries: number; best: number | null };
export const hrExamPractice = (token: string) => request<HrPracticeExam[]>('/hr/me/exam-practice', token);
export const hrStartExamPractice = (token: string, paperId: number) => request<{ attemptId: number }>(`/hr/me/exam-practice/${paperId}/start`, token, { method: 'POST' });
export const hrMyExams = (token: string) => request<HrExamItem[]>('/hr/me/exams', token);
type GeoBody = { lat: number; lng: number; accuracy: number } | null;
/** Markazdagi imtihon uchun telefon joylashuvi yuboriladi (server filial ichidaligini tekshiradi). */
export const hrStartExam = (token: string, assignmentId: number, coords: GeoBody = null) =>
  request<{ attemptId: number }>(`/hr/me/exams/${assignmentId}/start`, token, { method: 'POST', headers: json, body: JSON.stringify(coords ?? {}) });
/* ---------------- Yo'riqnoma bo'yicha imtihon (HR belgilagan) ---------------- */
export type HrGuideExamItem = {
  id: number; status: 'pending' | 'started' | 'done' | 'missed'; title: string; startsAt: string; endsAt: string; durationMin: number | null;
  passPercent: number; mode: 'online' | 'offline'; place: string; percent: number | null; passed: boolean | null; questionCount: number;
};
export const hrMyGuideExams = (token: string) => request<HrGuideExamItem[]>('/hr/me/guide-exams', token);
export const hrStartGuideExam = (token: string, assignmentId: number, coords: GeoBody = null) =>
  request<HrTestStart>(`/hr/me/guide-exams/${assignmentId}/start`, token, { method: 'POST', headers: json, body: JSON.stringify(coords ?? {}) });
export const hrExamPaper = (token: string, attemptId: number) => request<import('../../services/examEventsApi').SittingPaper>(`/hr/me/exam-attempts/${attemptId}/paper`, token);
export const hrSubmitExam = (token: string, attemptId: number, answers: Record<string, number | string>) =>
  request<{ saved: boolean; practice?: boolean; score: number; maxScore: number; needsGrading: boolean; openCount?: number }>(`/hr/me/exam-attempts/${attemptId}/submit`, token, { method: 'POST', body: JSON.stringify({ answers }) }, { 'Content-Type': 'application/json' });
export const hrUploadExamRecording = (token: string, attemptId: number, questionId: number, audio: Blob, durationSec: number) => {
  const form = new FormData();
  form.append('durationSec', String(durationSec));
  form.append('file', audio, 'answer');
  return request<{ saved: boolean }>(`/hr/me/exam-attempts/${attemptId}/speaking/${questionId}`, token, { method: 'POST', body: form });
};

export const hrTestsDue = (token: string) => request<HrTestDue>('/hr/me/tests/due', token);
export const hrTestStart = (token: string, kind: HrTestKind) =>
  request<HrTestStart>('/hr/me/tests/start', token, { method: 'POST', headers: json, body: JSON.stringify({ kind }) });
export const hrTestFinish = (token: string, id: number, answers: Array<number | string | null>) =>
  request<HrTestResult>(`/hr/me/tests/${id}/finish`, token, { method: 'POST', headers: json, body: JSON.stringify({ answers }) });

// ---- Ta'til va oylik varaqa ----
export type HrLeaveKind = 'vacation' | 'sick' | 'day_off' | 'unpaid' | 'early_leave' | 'late_arrival';
export type HrLeave = { id: number; kind: HrLeaveKind; dateFrom: string; dateTo: string; reason: string | null; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; decisionNote: string | null; timeAt?: string | null; managerStatus?: 'pending' | 'approved' | 'rejected' | null; managerNote?: string | null };
export type HrPayslip = {
  month: string; base: number; baseFull?: number | null; presentDays: number; plannedDays: number; absentDays: number; paidLeaveDays: number; unpaidLeaveDays: number;
  absentDeduction: number; unpaidDeduction: number; lateDeduction: number; lateMin: number; lateTimes?: number; leaveExtraDays?: number; leaveFine?: number; examFails?: number; examFine?: number; courseFails?: number; courseFine?: number; absentFine?: number; earlyMin?: number; earlyFine?: number; breakLateMin?: number; breakFine?: number; noCheckoutDays?: number; noCheckoutFine?: number; permitMin?: number; permitDays?: number; permitFine?: number; attendancePct?: number | null; attendanceBonus?: number; probationDeduction: number; adjustmentsTotal: number; net: number; status: 'approved' | 'paid';
} | null;
export type HrLeaveBalance = { year: number; quota: number | null; used: number; pending: number; remaining: number | null };
export const hrLeaveBalance = (token: string) => request<HrLeaveBalance>('/hr/me/leave-balance', token);

// ---- Mashq (natijasiz, istalgan vaqt) ----
export type HrPracticePaper = { id: number; title: string; description: string | null; purpose: 'hiring' | 'periodic'; durationMin: number | null; questions: number };
export type HrPracticeItem = { qid: number; text: string; options: string[]; level: string | null; imageUrl: string | null; kind: 'mcq' | 'short' | 'open' };
export type HrPracticeCheck = { correct: boolean | null; correctAnswer: string | null; sample: string | null; explanation: string | null };
export const hrPractice = (token: string) => request<HrPracticePaper[]>('/hr/me/practice', token);
export type HrGuideItem = {
  id: number; title: string; description: string | null; coverUrl: string | null; kind: 'public' | 'main'; updatedAt: string;
  lessonCount: number; done: number;
};
export type HrLessonFile = { url: string; name: string };
export type HrQuizQuestion = { text: string; options: string[] };
export type HrCourseLesson = {
  id: number; title: string; description: string | null; videoUrl: string | null; files: HrLessonFile[]; quiz: HrQuizQuestion[]; quizCount: number;
  watched: boolean; quizPercent: number | null; quizBest: number | null; quizAttempts: number; done: boolean; unlocked: boolean;
};
export type HrCourse = {
  id: number; title: string; description: string | null; coverUrl: string | null; kind: 'public' | 'main'; passPercent: number | null; durationMin: number | null;
  lessons: HrCourseLesson[];
};
export type HrQuizResult = { correct: number; total: number; percent: number; right: boolean[]; answers: number[] };
export const hrGuides = (token: string) => request<HrGuideItem[]>('/hr/me/guides', token);
export const hrCourse = (token: string, id: number) => request<HrCourse>(`/hr/me/guides/${id}`, token);
export const hrLessonWatched = (token: string, lessonId: number) => request<{ ok: boolean }>(`/hr/me/guides/lessons/${lessonId}/watched`, token, { method: 'POST' });
export const hrLessonQuiz = (token: string, lessonId: number, answers: number[]) =>
  request<HrQuizResult>(`/hr/me/guides/lessons/${lessonId}/quiz`, token, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answers }) });
export const hrPracticeStart = (token: string, paperId: number) =>
  request<{ paperId: number; title: string; items: HrPracticeItem[] }>(`/hr/me/practice/${paperId}/start`, token, { method: 'POST' });
export const hrPracticeCheck = (token: string, paperId: number, qid: number, answer: string) =>
  request<HrPracticeCheck>(`/hr/me/practice/${paperId}/check`, token, { method: 'POST', headers: json, body: JSON.stringify({ qid, answer }) });

export const hrLeaves = (token: string) => request<HrLeave[]>('/hr/me/leaves', token);
export const hrLeaveCreate = (token: string, body: { kind: HrLeaveKind; dateFrom: string; dateTo: string; reason?: string; timeAt?: string }) =>
  request<{ id: number }>('/hr/me/leaves', token, { method: 'POST', headers: json, body: JSON.stringify(body) });
export const hrLeaveCancel = (token: string, id: number) => request<{ id: number }>(`/hr/me/leaves/${id}/cancel`, token, { method: 'POST' });
// Hisob yo'q bo'lsa server bo'sh javob qaytaradi: request() uni `{}` ga aylantiradi.
export const hrPayslip = async (token: string): Promise<HrPayslip> => {
  const slip = await request<NonNullable<HrPayslip> | Record<string, never>>('/hr/me/payslip', token);
  return 'month' in slip ? (slip as NonNullable<HrPayslip>) : null;
};
