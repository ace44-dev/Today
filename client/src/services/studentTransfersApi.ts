import { adminApi } from './adminApi';

export type TransferStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface StudentTransfer {
  id: number;
  studentId: string;
  studentName: string;
  fromFilialId: number;
  fromFilial: string;
  toFilialId: number;
  toFilial: string;
  status: TransferStatus;
  note: string;
  decisionNote: string;
  createdAt: string;
  decidedAt: string | null;
  requestedBy: string | null;
  decidedBy: string | null;
}

export const getTransferTargets = () => adminApi<Array<{ id: number; name: string }>>('/student-transfers/targets');
export const getStudentTransfers = (direction: 'incoming' | 'outgoing') => adminApi<StudentTransfer[]>(`/student-transfers?direction=${direction}`);
export const requestStudentTransfer = (body: { studentId: string; toFilialId: number; note?: string }) =>
  adminApi<StudentTransfer>('/student-transfers', { method: 'POST', body: JSON.stringify(body) });
export const decideStudentTransfer = (id: number, action: 'approve' | 'reject', note?: string) =>
  adminApi<StudentTransfer>(`/student-transfers/${id}/${action}`, { method: 'POST', body: JSON.stringify({ note }) });
export const cancelStudentTransfer = (id: number) => adminApi<StudentTransfer>(`/student-transfers/${id}/cancel`, { method: 'POST' });

export const TRANSFER_STATUS: Record<TransferStatus, { label: string; className: string }> = {
  pending: { label: 'Kutilmoqda', className: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Tasdiqlandi', className: 'bg-green-100 text-green-800' },
  rejected: { label: 'Rad etildi', className: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Bekor qilindi', className: 'bg-gray-100 text-gray-600' },
};
