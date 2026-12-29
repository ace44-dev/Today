import { adminApi } from './adminApi';

export type PlanStatus = 'none' | 'draft' | 'active';

/** howToTeach: mavzu qanday o'tiladi; doneCriteria: dars qachon o'tilgan hisoblanadi (examiner yozadi). */
/** Mavzuning 3 darajali uy vazifasi testi holati (serverdan, faqat ko'rsatish uchun). */
export type TopicTestState = { level: number; questions: number; published: boolean };
export type PlanUnit = { id?: number; position?: number; title: string; level: number | null; howToTeach?: string; doneCriteria?: string; tests?: TopicTestState[] };

export type CoursePlanSummary = { subject: string; status: PlanStatus; unitCount: number; sourceName: string; updatedAt: string | null; authorName?: string | null };

export type CoursePlan = { subject: string; status: PlanStatus; sourceName: string; updatedAt: string | null; authorName?: string | null; units: Array<PlanUnit & { id: number; position: number }> };

const path = (subject: string) => `/course-plans/${encodeURIComponent(subject)}`;

export const listCoursePlans = () => adminApi<CoursePlanSummary[]>('/course-plans');
export const getCoursePlan = (subject: string) => adminApi<CoursePlan>(path(subject));
export const saveCoursePlanUnits = (subject: string, units: PlanUnit[]) =>
  adminApi<CoursePlan>(`${path(subject)}/units`, { method: 'PUT', body: JSON.stringify({ units }) });
export const confirmCoursePlan = (subject: string) => adminApi<CoursePlan>(`${path(subject)}/confirm`, { method: 'POST' });

export function importCoursePlan(subject: string, file: File): Promise<CoursePlan> {
  const body = new FormData();
  body.append('subject', subject);
  body.append('file', file);
  return adminApi<CoursePlan>('/course-plans/import', { method: 'POST', body });
}

export type GroupPlan = { subject: string; status: PlanStatus; units: Array<{ id: number; position: number; title: string; level: number | null; howToTeach?: string; doneCriteria?: string }>; total: number; done: number; lastTitle: string | null };

export const getGroupPlan = (groupId: number) => adminApi<GroupPlan>(`/course-plans/group/${groupId}`);
export const setLessonUnit = (lessonId: number, unitId: number | null) =>
  adminApi<{ lessonId: number; unitId: number | null; topic: string }>(`/course-plans/lessons/${lessonId}/unit`, { method: 'PUT', body: JSON.stringify({ unitId }) });
