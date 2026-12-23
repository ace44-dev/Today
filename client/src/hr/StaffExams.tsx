import { GraduationCap } from "lucide-react";
import { PageHeader } from "../admin/ui";
import { useCallback, useEffect, useState } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { hrPath } from "../services/subdomains";
import PaperEditorPage from "../author/PaperEditorPage";
import PapersPage from "../author/PapersPage";
import { AuthorScopeContext } from "../author/authorScope";
import HrExamAssign from "../admin/HrExamAssign";
import { ExamGradingDialog, ExamGradingList } from "../admin/HrExamGrading";
import { listExamGradingQueue, type ExamGradingQueueItem } from "../services/hrApi";
import { usePaperPages } from "../author/paperPages";
import "../admin/manager-shell.css";
import "../admin/manager-glass.css";
import "../author/author.css";

const SCOPE = { audience: "staff" as const, base: hrPath("/").replace(/\/$/, "") };

type View = "papers" | "start" | "grading";

/**
 * HR: xodimlar uchun fan va til imtihonlari. Uç tab: Varaqlar (muharrir), Imtihon boşlaş (fan tanlab tasodifiy tayinlaş), Baholaş.
 * Varaq muharriri muallif paneli bilan bir xil, faqat xodim varaqlari körinadi.
 */
export function StaffExamsPage() {
  const { pages } = usePaperPages();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "start" ? "start" : params.get("view") === "grading" ? "grading" : "papers";
  const [queue, setQueue] = useState<ExamGradingQueueItem[]>([]);
  const [grading, setGrading] = useState<number | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => listExamGradingQueue().then((q) => { setQueue(q); setError(""); }).catch((err: Error) => setError(err.message)), []);
  useEffect(() => { void load(); }, [load]);
  const go = (next: View) => setParams(next === "papers" ? {} : { view: next }, { replace: true });
  const TABS: Array<[View, string]> = [["papers", "Varaqlar"], ["start", "Imtihon boşlaş"], ["grading", "Baholaş"]];

  return (
    <AuthorScopeContext.Provider value={SCOPE}>
      <PageHeader icon={<GraduationCap size={20} />} title="Fan imtihonlari" description="Işdagi xodimlar uçun: fan va til bo‘yiça imtihon varaqlari, imtihon boşlaş va baholaş." />
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => go(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${view === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {label}{id === "grading" && queue.length > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{queue.length}</span>}
          </button>
        ))}
      </div>
      {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {view === "start" && <HrExamAssign onChanged={() => void load()} />}
      {view === "grading" && <ExamGradingList queue={queue} onOpen={setGrading} />}
      {view === "papers" && (
        <>
          <nav className="mb-4 flex flex-wrap gap-2" aria-label="Fanlar">
            {pages.map((page) => (
              <NavLink key={page.slug} to={`${SCOPE.base}/exams/${page.slug}`}
                className={({ isActive }) => `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold ${isActive ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
                <page.icon size={15} />{page.label}
              </NavLink>
            ))}
          </nav>
          <PapersPage />
        </>
      )}
      {grading !== null && <ExamGradingDialog id={grading} onClose={() => setGrading(null)} onDone={() => { setGrading(null); void load(); }} />}
    </AuthorScopeContext.Provider>
  );
}

export function StaffExamEditorPage() {
  return <AuthorScopeContext.Provider value={SCOPE}><PaperEditorPage /></AuthorScopeContext.Provider>;
}
