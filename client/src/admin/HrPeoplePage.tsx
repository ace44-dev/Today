import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UsersRound } from "lucide-react";
import { listApplications } from "../services/hrApi";
import EmployeesPage from "./EmployeesPage";
import HrApplicationsPage from "./HrApplicationsPage";
import { PageHeader } from "./ui";

type View = "all" | "probation" | "applications";
const TABS: Array<[View, string]> = [["all", "Barchasi"], ["probation", "Sinovdagilar"], ["applications", "Arizalar"]];

/** HR: xodimlarga oid hamma narsa bitta joyda. Barchasi, Sinovdagilar (tez qöşiş bilan) va Arizalar. */
export default function HrPeoplePage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("view");
  const view: View = raw === "probation" || raw === "applications" ? raw : "all";
  const [newApplications, setNewApplications] = useState(0);
  const loadBadge = useCallback(() => listApplications({ status: "new" }).then((d) => setNewApplications(d.stats.new)).catch(() => undefined), []);
  useEffect(() => { void loadBadge(); }, [loadBadge, view]);

  return (
    <div>
      <PageHeader icon={<UsersRound size={20} />} title="Xodimlar" description="Xodimlar kartasi, sinovdagilar va ishga kirish arizalari bir joyda." />
      <div className="mb-4 flex gap-2" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setParams(id === "all" ? {} : { view: id }, { replace: true })}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${view === id ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
            {label}{id === "applications" && newApplications > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{newApplications}</span>}
          </button>
        ))}
      </div>
      {view === "all" && <EmployeesPage embedded />}
      {view === "probation" && <EmployeesPage key="probation" embedded lockStatus="probation" />}
      {view === "applications" && <HrApplicationsPage embedded />}
    </div>
  );
}
