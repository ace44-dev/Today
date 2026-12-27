import { ArrowLeftToLine } from "lucide-react";
import { useLocation } from "react-router-dom";
import { roleLabel } from "../admin/staffRoles";
import { impersonationOrigin, stopImpersonation } from "../lib/impersonation";
import { getAdminUser } from "../services/auth";
import type { StaffUser } from "../services/api";

/** Yoshulli boshqa xodim panelida bo'lganda doim ko'rinib turadigan "Admin panelga qaytish" tugmasi (pastda: panellarning sarlavhasini yopmaydi). */
export function ImpersonationBar() {
  useLocation(); // sahifa almashganda qayta tekshiriladi
  const origin = impersonationOrigin();
  const user = getAdminUser();
  if (!origin || !user) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[80] flex justify-center px-2">
      <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-amber-400 py-1 pl-4 pr-1 text-sm text-amber-950 shadow-lg">
        <span className="truncate">Siz <b>{user.fullName}</b> ({roleLabel(user.role as StaffUser["role"]).replace(/\s*\(.*\)$/, "")}) panelidasiz</span>
        <button type="button" onClick={stopImpersonation}
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-amber-950 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black">
          <ArrowLeftToLine size={14} /> Admin panelga qaytiş
        </button>
      </div>
    </div>
  );
}
