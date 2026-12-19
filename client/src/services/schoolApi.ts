import { adminApi } from './adminApi';
import type { TeacherScheduleSlot } from './teacherApi';

export type SchoolTeacher = { id: number; fullName: string; email: string };
export type SchoolFilial = { id: number; name: string };
export type SchoolGroup = {
  id: number;
  name: string;
  schoolName: string;
  filialId?: number;
  filialName?: string;
  teacherId: number;
  teacherName: string;
  schedule: TeacherScheduleSlot[];
  studentCount: number;
};
export type SchoolSetupData = {
  teachers: SchoolTeacher[];
  filials: SchoolFilial[];
  groups: SchoolGroup[];
  lessonPlans: Array<{ id: number; groupId: number; groupName: string; lessonDate: string; topic: string }>;
  completedIntakes: Array<{
    id: string;
    fullName: string;
    grade: string;
    testResults: Array<{ subject: string; score: number; total: number; reached_level: number; completed_at: string }>;
    createdAt: string;
  }>;
};

export const getSchoolSetup = () => adminApi<SchoolSetupData>('/school/admin/bootstrap');
export const createSchoolTeacher = (input: { full_name: string; email: string; password: string }) =>
  adminApi<SchoolTeacher>('/school/admin/teachers', { method: 'POST', body: JSON.stringify(input) });
export const createSchoolGroup = (input: { name: string; teacher_id: number; filial_id: number; schedule: TeacherScheduleSlot[] }) =>
  adminApi<SchoolGroup>('/school/admin/groups', { method: 'POST', body: JSON.stringify(input) });
export const createSchoolStudent = (groupId: number, input: { full_name: string; grade: string; admission_level: string; intake_id?: string }) =>
  adminApi(`/school/admin/groups/${groupId}/students`, { method: 'POST', body: JSON.stringify(input) });
export const createLessonPlan = (input: { group_id: number; lesson_date: string; topic: string }) =>
  adminApi('/school/admin/lesson-plans', { method: 'POST', body: JSON.stringify(input) });
