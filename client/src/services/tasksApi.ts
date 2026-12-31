import { adminApi } from "./adminApi";

export type TaskStatus = "pending" | "in_progress" | "completed";

/** Bosqichga biriktirilgan fayl: rasm, video, PDF yoki Word/Excel/PowerPoint (`/uploads/...`). */
export interface TaskFile {
  url: string;
  name: string;
}

export interface TaskStep {
  id: number;
  position: number;
  title: string;
  completedAt: string | null;
  files?: TaskFile[];
}

export type TaskFileKind = "image" | "video" | "pdf" | "office";
/** Server bilan bir xil: bitta bosqichga eng ko'pi 10 ta fayl. */
export const MAX_STEP_FILES = 10;

export function taskFileKind(url: string): TaskFileKind {
  const ext = url.slice(url.lastIndexOf(".") + 1).toLowerCase();
  if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  if (["mp4", "webm"].includes(ext)) return "video";
  if (ext === "pdf") return "pdf";
  return "office";
}

/** Faylni turi bo'yicha mos yuklash manziliga yuboradi. */
export function uploadTaskFile(kind: TaskFileKind, file: File) {
  const body = new FormData();
  body.append("file", file);
  const route = kind === "pdf" ? "document" : kind;
  return adminApi<{ url: string; size: number; name: string }>(`/uploads/${route}`, { method: "POST", body });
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
export const createTask = (input: { title: string; description?: string; assigneeId?: number; assigneeRole?: string; kpiAmount?: number; dueDate?: string; steps: Array<{ title: string; files?: TaskFile[] }>; images?: string[] }) =>
  adminApi<Task[]>("/tasks", { method: "POST", body: JSON.stringify(input) });
export const updateTask = (id: number, input: { title?: string; description?: string; assigneeId?: number; kpiAmount?: number; dueDate?: string; addSteps?: Array<{ title: string; files?: TaskFile[] }>; stepFiles?: Array<{ id: number; files: TaskFile[] }>; images?: string[] }) =>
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

/** Tayyor vazifa (shablon): oldindan kiritiladi, kerak payti xodimga beriladi. */
export interface TaskTemplate {
  id: number;
  title: string;
  description: string;
  images: string[];
  steps: Array<{ title: string; files: TaskFile[] }>;
  /** Berilgan kundan necha kun ichida bajarilsin; null — muddatsiz. */
  dueDays: number | null;
  kpiAmount: number;
  createdById: number | null;
  createdByName: string | null;
  updatedAt: string;
}

export type TaskTemplateInput = Pick<TaskTemplate, "title" | "description" | "images" | "steps" | "dueDays"> & { kpiAmount?: number };

export const getTaskTemplates = () => adminApi<TaskTemplate[]>("/task-templates");
export const createTaskTemplate = (input: TaskTemplateInput) => adminApi<TaskTemplate>("/task-templates", { method: "POST", body: JSON.stringify(input) });
export const updateTaskTemplate = (id: number, input: TaskTemplateInput) => adminApi<TaskTemplate>(`/task-templates/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteTaskTemplate = (id: number) => adminApi<{ deleted: boolean }>(`/task-templates/${id}`, { method: "DELETE" });
