import { adminApi } from "./adminApi";

export type Audience = "staff" | "students" | "all";
export interface Announcement {
  id: number; title: string; body: string; audience: Audience; roles: string[] | null;
  filialId: number | null; filialName: string | null; createdBy: number | null; authorName: string | null; authorRole: string | null;
  createdAt: string; readCount: number; read: boolean; canDelete: boolean;
}

/** E'lon yozadigan rahbariyat rollari (server bilan bir xil). */
export const ANNOUNCEMENT_AUTHORS = ["superadmin", "head_manager", "hr"];

export const getAnnouncements = () => adminApi<Announcement[]>("/announcements");
export const getAnnouncementsUnread = () => adminApi<{ count: number }>("/announcements/unread");
export const readAllAnnouncements = () => adminApi<{ ok: boolean }>("/announcements/read-all", { method: "POST" });
export const createAnnouncement = (body: { title: string; body: string; audience: Audience; filialId: number | null; roles: string[] | null }) =>
  adminApi<Announcement>("/announcements", { method: "POST", body: JSON.stringify(body) });
export const deleteAnnouncement = (id: number) => adminApi<{ ok: boolean }>(`/announcements/${id}`, { method: "DELETE" });
