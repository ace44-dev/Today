import { useState } from "react";
import { primaryButton, secondaryButton } from "../admin/ui";
import ProjectMoneyPage from "./ProjectMoneyPage";
import ProjectStudentsPage from "./ProjectStudentsPage";

/** Moliyachi uchun loyihalar: o'quvchi to'lovlarini kiritish va oy sverkasi bitta joyda. */
export default function AccountantProjectsPage() {
  const [tab, setTab] = useState<"students" | "money">("students");
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <button type="button" className={tab === "students" ? primaryButton : secondaryButton} onClick={() => setTab("students")}>Öquvçilar va tölovlar</button>
        <button type="button" className={tab === "money" ? primaryButton : secondaryButton} onClick={() => setTab("money")}>Sverka va öqituvçi ulushi</button>
      </div>
      {tab === "students" ? <ProjectStudentsPage /> : <ProjectMoneyPage />}
    </div>
  );
}
