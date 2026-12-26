import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { UsersRound } from "lucide-react";
import { HR_CHANGED_EVENT, listApplications, listEmployees } from "../services/hrApi";
import EmployeesPage from "./EmployeesPage";
import HrApplicationsPage from "./HrApplicationsPage";
import { PageHeader } from "./ui";

type View = "all" | "probation" | "probation_done" | "applications";
const TABS: Array<[View, string]> = [["all", "Barchasi"], ["probation", "Sinovdagilar"], ["probation_done", "Sinov tugaganlar"], ["applications", "Arizalar"]];

/** HR: xodimlarga oid hamma narsa bitta joyda. Barchasi, Sinovdagilar (tez qöşiş bilan), Sinov tugaganlar (qaror kutadi) va Arizalar. */
export default function HrPeoplePage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("view");
  const view: View = raw === "probation" || raw === "probation_done" || raw === "applications" ? raw : "all";
  const [newApplications, setNewApplications] = useState(0);
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  const loadBadge = useCallback(() => listApplications({ status: "new" }).then((d) => setNewApplications(d.stats.new)).catch(() => undefined), []);
  const [doneCount, setDoneCount] = useState(0);
  useEffect(() => { void loadBadge(); }, [loadBadge, view]);
  useEffect(() => {
    // Faqat son kerak: statistikadan olinadi; qabul/cho'zishdan keyin ham yangilanadi.
    const load = () => listEmployees({ status: "probation_done" }).then((d) => setDoneCount(d.stats.probationDone ?? d.items.length)).catch(() => undefined);
    void load();
    window.addEventListener(HR_CHANGED_EVENT, load);
    return () => window.removeEventListener(HR_CHANGED_EVENT, load);
  }, [view]);

  return (
    <div>
      <PageHeader icon={<UsersRound size={20} />} title="Xodimlar" description="Xodimlar kartasi, sinovdagilar va ishga kirish arizalari bir joyda."
        actions={<div ref={setActions} className="flex flex-wrap items-center justify-end gap-2" />} />
      <div className="mb-5 mt-1 inline-flex gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setParams(id === "all" ? {} : { view: id }, { replace: true })}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${view === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {label}{id === "probation_done" && doneCount > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{doneCount}</span>}{id === "applications" && newApplications > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{newApplications}</span>}
          </button>
        ))}
      </div>
      {view === "all" && <EmployeesPage embedded actionsTarget={actions} />}
      {view === "probation" && <EmployeesPage key="probation" embedded lockStatus="probation_active" actionsTarget={actions} />}
      {view === "probation_done" && <EmployeesPage key="probation_done" embedded lockStatus="probation_done" actionsTarget={actions} />}
      {view === "applications" && <HrApplicationsPage embedded />}
    </div>
  );
}
