import { adminApi } from "./adminApi";

const API_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

/** Serverga yuklangan fayl (`/uploads/...`) API manzili orqali beriladi; boshqa yo'llar o'z holicha. */
export function assetUrl(path: string | null | undefined): string {
  if (!path) return "";
  return path.startsWith("/uploads/") ? `${API_URL}${path}` : path;
}

export interface SiteTeacher {
  id: number;
  name: string;
  subject: string;
  experience: string;
  tag: string;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

export type SiteTeacherInput = Partial<Pick<SiteTeacher, "name" | "subject" | "experience" | "tag" | "sortOrder" | "isActive">> & {
  imageUrl?: string;
};

export interface SiteInfo {
  phone: string | null;
  address: string | null;
  instagram: string | null;
  telegram: string | null;
  mapLink: string | null;
  logoUrl: string | null;
}

export interface GalleryItem {
  id: number;
  imageUrl: string;
  caption: string;
  sortOrder: number;
}

async function publicGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) throw new Error("Ma’lumotni yuklab bo‘lmadi.");
  return response.json() as Promise<T>;
}

export const getSiteTeachers = () => publicGet<SiteTeacher[]>("/site/teachers");
export const getSiteInfo = () => publicGet<SiteInfo>("/site/info");

export const getAdminSiteTeachers = () => adminApi<SiteTeacher[]>("/site/admin/teachers");
export const createSiteTeacher = (input: SiteTeacherInput) =>
  adminApi<SiteTeacher>("/site/teachers", { method: "POST", body: JSON.stringify(input) });
export const updateSiteTeacher = (id: number, input: SiteTeacherInput) =>
  adminApi<SiteTeacher>(`/site/teachers/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteSiteTeacher = (id: number) => adminApi<{ deleted: true }>(`/site/teachers/${id}`, { method: "DELETE" });
export const updateSiteInfo = (input: Partial<Record<keyof SiteInfo, string>>) =>
  adminApi<SiteInfo>("/site/info", { method: "PATCH", body: JSON.stringify(input) });

export type UploadKind = "image" | "document" | "audio";
export const UPLOAD_LIMIT_MB: Record<UploadKind, number> = { image: 5, document: 20, audio: 30 };

/** Faylni serverga yuboradi va saqlangan joyning yo'lini (`/uploads/...`) qaytaradi. */
export function uploadFile(kind: UploadKind, file: File) {
  const body = new FormData();
  body.append("file", file);
  return adminApi<{ url: string; size: number; name: string }>(`/uploads/${kind}`, { method: "POST", body });
}

export const getGallery = () => publicGet<GalleryItem[]>("/site/gallery");
export const addGalleryItem = (input: { imageUrl: string; caption?: string }) =>
  adminApi<GalleryItem>("/site/gallery", { method: "POST", body: JSON.stringify(input) });
export const updateGalleryItem = (id: number, input: { caption?: string }) =>
  adminApi<GalleryItem>(`/site/gallery/${id}`, { method: "PATCH", body: JSON.stringify(input) });
export const deleteGalleryItem = (id: number) => adminApi<{ deleted: true }>(`/site/gallery/${id}`, { method: "DELETE" });

/** Xodim o'z profil rasmini almashtiradi (bo'sh qator — olib tashlaydi). */
export const setMyAvatar = (avatarUrl: string) =>
  adminApi<{ avatarUrl: string | null }>("/users/me/avatar", { method: "PATCH", body: JSON.stringify({ avatarUrl }) });
