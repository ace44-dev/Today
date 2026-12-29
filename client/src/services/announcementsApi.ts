import { adminApi } from "./adminApi";

export type Audience = "staff" | "students" | "all";
export type AnnouncementKind = "note" | "exam" | "event" | "meeting";
export const KIND_LABEL: Record<AnnouncementKind, string> = { note: "Oddiy xabar", exam: "Imtihon", event: "Tadbir", meeting: "Yig‘iliş" };

export { eventWhen } from "../lib/eventWhen";

export interface Announcement {
  id: number; title: string; body: string; audience: Audience; roles: string[] | null;
  filialId: number | null; filialName: string | null; createdBy: number | null; authorName: string | null; authorRole: string | null;
  createdAt: string; readCount: number; read: boolean; canDelete: boolean;
  kind: AnnouncementKind; eventAt: string | null; place: string | null; groupIds: number[] | null; groupNames: string[] | null;
}

/** E'lon yozadigan rahbariyat rollari (server bilan bir xil). */
export const ANNOUNCEMENT_AUTHORS = ["superadmin", "head_manager", "hr"];

export const getAnnouncements = () => adminApi<Announcement[]>("/announcements");
export const getAnnouncementsUnread = () => adminApi<{ count: number }>("/announcements/unread");
export const readAllAnnouncements = () => adminApi<{ ok: boolean }>("/announcements/read-all", { method: "POST" });
export const createAnnouncement = (body: {
  title: string; body: string; audience: Audience; filialId: number | null; roles: string[] | null;
  kind: AnnouncementKind; eventDate: string | null; eventTime: string | null; place: string | null; groupIds: number[] | null;
}) =>
  adminApi<Announcement>("/announcements", { method: "POST", body: JSON.stringify(body) });
export const deleteAnnouncement = (id: number) => adminApi<{ ok: boolean }>(`/announcements/${id}`, { method: "DELETE" });
