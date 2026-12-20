import { adminApi } from './adminApi';
export { getActiveFilial, setActiveFilial } from './filialStore';

export interface FilialLite {
  id: number;
  name: string;
}

/** Superadmin filiallar sahifasi uchun to'liq ma'lumot. */
export interface FilialFull extends FilialLite {
  address: string | null;
  isActive: boolean;
  /** Guruh imtihonlari shu filialda o'tadi. */
  hostsExams: boolean;
  staffCount: number;
  lawyerCount: number;
  groupCount: number;
}

export const getMyFilials = () => adminApi<FilialLite[]>('/filials/mine');
export const getFilials = () => adminApi<FilialFull[]>('/filials');
export const createFilial = (body: { name: string; address?: string }) =>
  adminApi<FilialFull>('/filials', { method: 'POST', body: JSON.stringify(body) });
export const updateFilial = (id: number, body: { name?: string; address?: string; isActive?: boolean; hostsExams?: boolean }) =>
  adminApi<FilialFull>(`/filials/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
