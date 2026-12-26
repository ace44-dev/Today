import { adminApi } from './adminApi';

export type ScoreKey = 'behaviour' | 'homework' | 'understanding' | 'memorization';
export type WeeklyRow = { id: number; role: 'teacher' | 'support'; weekStart: string; studentId: number; studentName: string; groupName: string | null; note: string | null; submittedAt: string | null } & Record<ScoreKey, number | null>;
export type WeeklyView = { weekStart: string; weekEnd: string; graceWeek: string | null; rows: WeeklyRow[]; missedThisMonth: number };
export const getMyWeeklyReviews = () => adminApi<WeeklyView>('/staff/weekly-reviews');
export const saveWeeklyReview = (id: number, body: Record<ScoreKey, number> & { note?: string }) =>
  adminApi<{ saved: boolean }>(`/staff/weekly-reviews/${id}`, { method: 'PUT', body: JSON.stringify(body) });

export type SupportBooking = { id: number; date: string; hour: number; studentName: string; groupName: string | null };
export const getMySupportBookings = () => adminApi<SupportBooking[]>('/staff/support-bookings');

export type QualityPerson = { userId: number; name: string; role: string; target: 'lesson' | 'support' | 'manager'; responses: number; no: number; yes: number; yes2: number; yes2Pct: number; flagged: boolean };
export type QualityWeekly = { userId: number; name: string; role: 'teacher' | 'support'; weekStart: string; total: number; submitted: number };
export type QualityReport = { days: number; thresholdPct: number; people: QualityPerson[]; weekly: QualityWeekly[]; currentWeek: string };
export const getQualityReport = (days: number) => adminApi<QualityReport>(`/quality/report?days=${days}`);

export type FeedbackQuestion = { id: number; target: 'lesson' | 'support' | 'manager'; text: string; position: number; isActive: boolean };
export type QualitySettings = { coinPerSurvey: number; yes2ThresholdPct: number; slotCapacity: number; questions: FeedbackQuestion[] };
export const getQualitySettings = () => adminApi<QualitySettings>('/quality/settings');
export const saveQualitySettings = (body: Partial<Omit<QualitySettings, 'questions'>>) =>
  adminApi<QualitySettings>('/quality/settings', { method: 'PUT', body: JSON.stringify(body) });
export const addFeedbackQuestion = (target: FeedbackQuestion['target'], text: string) =>
  adminApi<{ id: number }>('/quality/questions', { method: 'POST', body: JSON.stringify({ target, text }) });
export const updateFeedbackQuestion = (id: number, body: { text?: string; isActive?: boolean }) =>
  adminApi<{ id: number }>(`/quality/questions/${id}`, { method: 'PATCH', body: JSON.stringify(body) });

export type SupportSchedule = { userId: number; name: string; weekdays: number[]; startHour: number; endHour: number; configured: boolean };
export const getSupportSchedules = () => adminApi<SupportSchedule[]>('/quality/support-schedules');
export const saveSupportSchedule = (userId: number, body: { weekdays: number[]; startHour: number; endHour: number }) =>
  adminApi<{ saved: boolean }>(`/quality/support-schedules/${userId}`, { method: 'PUT', body: JSON.stringify(body) });
