import { GraduationCap } from "lucide-react";
import { PageHeader } from "../admin/ui";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, NavLink, useParams, useSearchParams } from "react-router-dom";
import { hrPath } from "../services/subdomains";
import PapersPage from "../author/PapersPage";
import { AuthorScopeContext } from "../author/authorScope";
import HrExamAssign from "../admin/HrExamAssign";
import { ExamGradingDialog, ExamGradingList } from "../admin/HrExamGrading";
import { listExamGradingQueue, listExamPapers, type ExamGradingQueueItem } from "../services/hrApi";
import { usePaperPages } from "../author/paperPages";
import "../admin/manager-shell.css";
import "../admin/manager-glass.css";
import "../author/author.css";

/** HR varaq tuzmaydi: savol tuzuvchi nashr qilgan varaqlarni faqat ko'radi (readOnly) va imtihonga qo'yadi. */
const SCOPE = { audience: "staff" as const, base: hrPath("/").replace(/\/$/, ""), readOnly: true };

type View = "papers" | "start" | "grading";

/**
 * HR: xodimlar uchun fan va til imtihonlari. Uç tab: Varaqlar (savol tuzuvchi nashr qilganlari, faqat ko'rish),
 * Imtihon boşlaş (fan tanlab tasodifiy tayinlaş), Baholaş.
 */
export function StaffExamsPage() {
  const { pages, ready } = usePaperPages();
  const { slug } = useParams();
  const [params, setParams] = useSearchParams();
  /** Fan bo'yicha nashr qilingan varaqlar soni: varag'i yo'q fanlar ro'yxatda chiqmaydi. */
  const [counts, setCounts] = useState<Map<string, number> | null>(null);
  useEffect(() => {
    listExamPapers().then((list) => {
      const map = new Map<string, number>();
      for (const p of list) map.set(p.subject, (map.get(p.subject) ?? 0) + 1);
      setCounts(map);
    }).catch(() => setCounts(new Map()));
  }, []);
  const subjectPages = useMemo(() => pages.filter((page) => counts?.has(page.subject)), [pages, counts]);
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
      <PageHeader icon={<GraduationCap size={20} />} title="Fan imtihonlari" description="Işdagi xodimlar uçun fan va til imtihonlari. Varaqlarni savol tuzuvchi tayyorlaydi, siz imtihonni boşlaysiz va baholaysiz." />
      <div className="mb-5 mt-4 inline-flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => go(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${view === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {label}{id === "grading" && queue.length > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{queue.length}</span>}
          </button>
        ))}
      </div>
      {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {view === "start" && <HrExamAssign key={params.get("subject") ?? ""} initialSubject={params.get("subject") ?? ""} onChanged={() => void load()} />}
      {view === "grading" && <ExamGradingList queue={queue} onOpen={setGrading} />}
      {view === "papers" && (
        <>
          {ready && counts && subjectPages.length > 0 && !subjectPages.some((page) => page.slug === slug) && <Navigate to={`${SCOPE.base}/exams/${subjectPages[0].slug}`} replace />}
          {subjectPages.length > 0 && (
            <nav className="mb-4 flex flex-wrap gap-2" aria-label="Fanlar">
              {subjectPages.map((page) => (
                <NavLink key={page.slug} to={`${SCOPE.base}/exams/${page.slug}`}
                  className={({ isActive }) => `inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-sm font-semibold transition-colors ${isActive ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>
                  <page.icon size={15} />{page.label}<span style={{ opacity: 0.6 }}>{counts?.get(page.subject)}</span>
                </NavLink>
              ))}
            </nav>
          )}
          {counts && subjectPages.length === 0
            ? <p className="rounded-2xl border border-gray-200 bg-white px-5 py-8 text-center text-sm text-gray-500">Naşr qilingan varaq yöq. Savol tuzuvchi varaq tayyorlab naşr qilgaç, u şu yerda çiqadi.</p>
            : <PapersPage />}
        </>
      )}
      {grading !== null && <ExamGradingDialog id={grading} onClose={() => setGrading(null)} onDone={() => { setGrading(null); void load(); }} />}
    </AuthorScopeContext.Provider>
  );
}

/** HR varaqni tahrirlamaydi: eski muharrir havolalari ro'yxatga qaytadi. */
export function StaffExamEditorPage() {
  return <Navigate to={`${SCOPE.base}/exams`} replace />;
}
