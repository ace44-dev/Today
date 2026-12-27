import { adminApi } from "./adminApi";

export type TaskStatus = "pending" | "in_progress" | "completed";

export interface TaskStep {
  id: number;
  position: number;
  title: string;
  completedAt: string | null;
}

export interface Task {
  id: number;
  title: string;
  description: string;
  assigneeId: number;
  assigneeName: string;
  assigneeRole: string;
  createdByName: string | null;
  createdById: number | null;
  dueDate: string | null;
  createdAt: string;
  /** Vazifa 100% bajarilganda xodimga yoziladigan KPI (so'm); 0 bo'lsa KPI yo'q. */
  kpiAmount: number;
  /** KPI xodimga allaqachon yozilganmi. */
  kpiAwarded: boolean;
  /** Biriktirilgan rasmlar (`/uploads/...`). */
  images: string[];
  steps: TaskStep[];
  status: TaskStatus;
  doneSteps: number;
  totalSteps: number;
  progress: number;
  overdue: boolean;
}

export interface TaskAssignee {
  id: number;
  fullName: string;
  role: string;
}

export interface UserNotification {
  id: number;
  kind: string;
  title: string;
  body: string;
  taskId: number | null;
  readAt: string | null;
  createdAt: string;
}

export const getTasks = (params: { assigneeId?: number; status?: string } = {}) => {
  const query = new URLSearchParams();
  if (params.assigneeId) query.set("assigneeId", String(params.assigneeId));
  if (params.status) query.set("status", params.status);
  const suffix = query.toString();
  return adminApi<Task[]>(`/tasks${suffix ? `?${suffix}` : ""}`);
};
export const getTaskAssignees = () => adminApi<TaskAssignee[]>("/tasks/assignees");
/** Bitta xodimga (`assigneeId`) yoki butun rolga (`assigneeRole`: har xodimga alohida vazifa) beriladi. */
export const createTask = (input: { title: string; description?: string; assigneeId?: number; assigneeRole?: string; kpiAmount?: number; dueDate?: string; steps: Array<{ title: string }>; images?: string[] }) =>
  adminApi<Task[]>("/tasks", { method: "POST", body: JSON.stringify(input) });
export const updateTask = (id: number, input: { title?: string; description?: string; assigneeId?: number; kpiAmount?: number; dueDate?: string; addSteps?: Array<{ title: string }>; images?: string[] }) =>
  adminApi<Task>(`/tasks/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const completeTaskStep = (taskId: number, stepId: number) =>
  adminApi<Task>(`/tasks/${taskId}/steps/${stepId}/complete`, { method: "PATCH" });
export const deleteTask = (id: number) => adminApi<{ deleted: boolean }>(`/tasks/${id}`, { method: "DELETE" });

export const getMyNotifications = (limit = 30) =>
  adminApi<{ items: UserNotification[]; unread: number }>(`/my-notifications?limit=${limit}`);
export const markNotificationRead = (id: number) => adminApi<{ ok: boolean }>(`/my-notifications/${id}/read`, { method: "PATCH" });
export const markAllNotificationsRead = () => adminApi<{ ok: boolean }>("/my-notifications/read-all", { method: "POST" });

export interface TaskCounts {
  total: number;
  completed: number;
  inProgress: number;
  pending: number;
  overdue: number;
  completionRate: number;
}

export interface TaskStats {
  totals: TaskCounts;
  byAssignee: Array<TaskCounts & { assigneeId: number; fullName: string; role: string; avgHours: number | null }>;
}

export const getTaskStats = () => adminApi<TaskStats>("/tasks/stats");
