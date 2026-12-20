import { adminApi } from './adminApi';

export type CourseGroupKey = 'english' | 'sat' | 'languages' | 'school' | 'kids' | 'president' | 'other';

/** Qabul anketasidagi kurs (bazadagi katalog). */
export interface CatalogCourse {
  id: number;
  name: string;
  groupKey: CourseGroupKey;
  duration: string;
  /** Imtihon savol bankidagi fan nomlari. */
  examSubjects: string[];
  /** CEFR/IELTS kabi: Listening, Reading, Writing testi beriladi. */
  skillsExam: boolean;
  isActive: boolean;
  monthlyPrice: number;
  studentCount: number;
}

export interface CourseInput {
  name: string;
  groupKey: CourseGroupKey;
  duration?: string;
  examSubjects?: string[];
  skillsExam?: boolean;
  monthlyPrice?: number;
}

export const getCourseCatalog = () => adminApi<CatalogCourse[]>('/course-catalog');
export const createCatalogCourse = (body: CourseInput) =>
  adminApi<CatalogCourse>('/course-catalog', { method: 'POST', body: JSON.stringify(body) });
export const updateCatalogCourse = (id: number, body: Partial<Omit<CourseInput, 'name'>> & { isActive?: boolean }) =>
  adminApi<CatalogCourse>(`/course-catalog/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
export const deleteCatalogCourse = (id: number) => adminApi<{ ok: boolean }>(`/course-catalog/${id}`, { method: 'DELETE' });

export const GROUP_TITLES: Record<CourseGroupKey, string> = {
  english: 'Ingliz tili',
  sat: 'SAT',
  languages: 'Boşqa tillar',
  school: 'Maktab fanlari',
  kids: 'Kids guruhlari',
  president: 'Prezident maktabi',
  other: 'Boşqa kurslar',
};
