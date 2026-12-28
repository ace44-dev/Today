import { adminApi } from './adminApi';

export type ScoreKey = 'behaviour' | 'homework' | 'understanding' | 'memorization';
export type WeeklyRow = { id: number; role: 'teacher' | 'support'; weekStart: string; studentId: number; studentName: string; groupName: string | null; note: string | null; submittedAt: string | null } & Record<ScoreKey, number | null>;
export type WeeklyView = { weekStart: string; weekEnd: string; graceWeek: string | null; rows: WeeklyRow[]; missedThisMonth: number };
export const getMyWeeklyReviews = () => adminApi<WeeklyView>('/staff/weekly-reviews');
export const saveWeeklyReview = (id: number, body: Record<ScoreKey, number> & { note?: string }) =>
  adminApi<{ saved: boolean }>(`/staff/weekly-reviews/${id}`, { method: 'PUT', body: JSON.stringify(body) });

export type SupportBooking = { id: number; date: string; hour: number; studentName: string; groupName: string | null };
export const getMySupportBookings = () => adminApi<SupportBooking[]>('/staff/support-bookings');

export type FeedbackTarget = 'lesson' | 'support' | 'manager' | 'accountant';
export type FeedbackQuestion = { id: number; target: FeedbackTarget; text: string; position: number; isActive: boolean };
export type QualitySettings = { coinPerSurvey: number; slotCapacity: number; questions: FeedbackQuestion[] };
export const getQualitySettings = () => adminApi<QualitySettings>('/quality/settings');
export const saveQualitySettings = (body: Partial<Omit<QualitySettings, 'questions'>>) =>
  adminApi<QualitySettings>('/quality/settings', { method: 'PUT', body: JSON.stringify(body) });
export const addFeedbackQuestion = (target: FeedbackTarget, text: string) =>
  adminApi<{ id: number }>('/quality/questions', { method: 'POST', body: JSON.stringify({ target, text }) });
export const updateFeedbackQuestion = (id: number, body: { text?: string; isActive?: boolean }) =>
  adminApi<{ id: number }>(`/quality/questions/${id}`, { method: 'PATCH', body: JSON.stringify(body) });

/** Xodim kartasi: o'quvchilar shu xodim haqida bergan javoblari (har savol bo'yicha "Ha" / "Yo'q"). */
export type StaffRatings = {
  days: number; responses: number; questions: Array<{ target: FeedbackTarget; questionId: number; text: string; yes: number; no: number }>;
  /** O'quvchilar yozgan shikoyat va fikrlar (o'quvchi nomisiz). */
  comments: Array<{ target: FeedbackTarget; text: string; createdAt: string }>;
};
export const getStaffRatings = (userId: number, days = 90) => adminApi<StaffRatings>(`/quality/ratings/${userId}?days=${days}`);
