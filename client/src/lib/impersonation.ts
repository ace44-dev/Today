import { adminApi } from "../services/adminApi";
import { freshSessionUrl, getAdminToken, getAdminUser, homePathFor, storeLoginSession, type AdminUser, type AppRole } from "../services/auth";
import { readSharedCookie, removeSharedCookie, writeSharedCookie } from "../services/sharedAuthCookie";
import { isOnRoleHost, moduleForRole, modulePath, moduleUrl } from "../services/subdomains";

/** Yoshullining asl sessiyasi: boshqa xodim paneliga kirganda shu yerda saqlanadi (subdomenlar orasida umumiy cookie). */
const ORIGIN_TOKEN = "today_origin_token";
const ORIGIN_USER = "today_origin_user";

export interface ImpersonationTarget { id: number; fullName: string; role: AppRole; position: string | null; filialName: string | null }

export const getImpersonationTargets = () => adminApi<ImpersonationTarget[]>("/auth/impersonate/targets");

/** Joriy token Yoshulli tomonidan berilgan "boshqa xodim" tokenimi (`imp` bor). */
function tokenIsImpersonated(token: string | null): boolean {
  if (!token) return false;
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { imp?: number };
    return typeof payload.imp === "number";
  } catch {
    return false;
  }
}

/** Yoshulli boshqa xodim panelida bo'lsa, asl Yoshulli hisobi; aks holda null. */
export function impersonationOrigin(): AdminUser | null {
  if (!tokenIsImpersonated(getAdminToken())) return null;
  const raw = readSharedCookie(ORIGIN_USER);
  if (!raw || !readSharedCookie(ORIGIN_TOKEN)) return null;
  try {
    return JSON.parse(raw) as AdminUser;
  } catch {
    return null;
  }
}

/** Rolning o'z paneliga o'tadi (kirish oynasidagi qoida bilan bir xil). */
function goToRoleHome(role: AppRole): void {
  const target = moduleForRole(role);
  const destination = ["warehouse", "branch", "qabul", "publisher"].includes(target)
    ? undefined
    : ["superadmin", "manager", "yurist", "accountant", "hr", "support"].includes(target) ? homePathFor(role) : undefined;
  const path = modulePath(target, destination);
  window.location.assign(isOnRoleHost(target, role) ? path : freshSessionUrl(moduleUrl(target, path, role)));
}

export async function startImpersonation(userId: number): Promise<void> {
  const token = getAdminToken();
  const me = getAdminUser();
  if (!token || !me || me.role !== "superadmin") throw new Error("Faqat Yoshulli boşqa panelga kira oladi.");
  const session = await adminApi<{ accessToken: string; user: AdminUser }>(`/auth/impersonate/${userId}`, { method: "POST" });
  writeSharedCookie(ORIGIN_TOKEN, token);
  writeSharedCookie(ORIGIN_USER, JSON.stringify(me));
  storeLoginSession(session.accessToken, session.user);
  goToRoleHome(session.user.role);
}

export function clearImpersonationOrigin(): void {
  removeSharedCookie(ORIGIN_TOKEN);
  removeSharedCookie(ORIGIN_USER);
}

/** "Admin panelga qaytish": Yoshullining asl sessiyasini tiklaydi. */
export function stopImpersonation(): void {
  const token = readSharedCookie(ORIGIN_TOKEN);
  const raw = readSharedCookie(ORIGIN_USER);
  clearImpersonationOrigin();
  if (!token || !raw) {
    window.location.assign("/login");
    return;
  }
  const user = JSON.parse(raw) as AdminUser;
  storeLoginSession(token, user);
  goToRoleHome(user.role);
}
