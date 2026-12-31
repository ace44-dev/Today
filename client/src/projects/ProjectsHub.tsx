import { useState } from "react";
import { getUserRole } from "../services/auth";
import { primaryButton, secondaryButton } from "../admin/ui";
import ProjectAttendancePage from "./ProjectAttendancePage";
import ProjectMoneyPage from "./ProjectMoneyPage";
import ProjectSettingsPage from "./ProjectSettingsPage";
import ProjectStudentsPage from "./ProjectStudentsPage";

export type ProjectsTab = "students" | "attendance" | "money" | "settings";

const LABEL: Record<ProjectsTab, string> = {
  students: "Öquvçilar",
  attendance: "Kunlik davomat",
  money: "Sverka va öqituvçi ulushi",
  settings: "Loyiha şartlari",
};

/**
 * Davlat loyihalari (2+6, UzEdu, Vaucher) o'z panellarida: menejer o'quvchi va davomat, moliyachi to'lov va sverka,
 * Yoshulli hammasini va shartlarni ko'radi. Alohida loyiha paneli yo'q.
 */
function tabsFor(role: string | null): ProjectsTab[] {
  // Yoshulli davomat olmaydi: uni o'qituvchi va menejer guruh jurnalida oladi.
  if (role === "superadmin") return ["students", "money", "settings"];
  if (role === "accountant" || role === "chief_accountant") return ["students", "money"];
  return ["students", "attendance"];
}

export default function ProjectsHub({ tabs: given }: { tabs?: ProjectsTab[] }) {
  const [tabs] = useState(() => given ?? tabsFor(getUserRole()));
  const [tab, setTab] = useState<ProjectsTab>(tabs[0]);
  // Tablar har bölimning sarlavhasidan keyin turadi (boşqa sahifalar kabi).
  const nav = tabs.length > 1 ? (
    <div className="flex flex-wrap gap-2">
      {tabs.map((t) => (
        <button key={t} type="button" className={tab === t ? primaryButton : secondaryButton} onClick={() => setTab(t)}>{LABEL[t]}</button>
      ))}
    </div>
  ) : null;
  return (
    <div className="space-y-4">
      {tab === "students" && <ProjectStudentsPage nav={nav} />}
      {tab === "attendance" && <ProjectAttendancePage nav={nav} />}
      {tab === "money" && <ProjectMoneyPage nav={nav} />}
      {tab === "settings" && <ProjectSettingsPage nav={nav} />}
    </div>
  );
}
