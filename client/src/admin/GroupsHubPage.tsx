import { lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Yoshulli uçun guruhlarga oid hamma narsa bitta bölimda:
 * guruhlar röyxati, natijalar tekşiruvi, tugatilgan guruhlar, fan mavzulari va har mavzuning 3 darajali testi.
 * Har tab öz sahifasini oçadi; boşqa rollar şu sahifalarni öz menyusidan alohida oçadi.
 */
const GroupsPage = lazy(() => import("./GroupsPage"));
const ResultsReviewPage = lazy(() => import("./ResultsReviewPage"));
const EndedGroupsPage = lazy(() => import("./EndedGroupsPage"));
const CoursePlansAdminPage = lazy(() => import("../course-plans/CoursePlansAdminPage"));
const TopicTestsPage = lazy(() => import("../course-plans/TopicTestsPage"));

const TABS = [
  { id: "list", label: "Guruhlar röyxati" },
  { id: "results", label: "Natijalar" },
  { id: "ended", label: "Tugatilgan guruhlar" },
  { id: "plans", label: "Mavzular" },
  { id: "tests", label: "Mavzu testlari" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function GroupsHubPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab");
  const tab: TabId = TABS.some((item) => item.id === raw) ? (raw as TabId) : "list";
  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Guruhlar bölimi" className="flex flex-wrap gap-1 rounded-xl border border-gray-200 bg-white p-1">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id}
            onClick={() => setParams(item.id === "list" ? {} : { tab: item.id }, { replace: true })}
            className={`min-h-10 flex-1 rounded-lg px-3 text-sm font-semibold transition sm:flex-none sm:px-5 ${tab === item.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {item.label}
          </button>
        ))}
      </div>
      <Suspense fallback={<p className="p-8 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</p>}>
        {tab === "list" ? <GroupsPage /> : tab === "results" ? <ResultsReviewPage /> : tab === "ended" ? <EndedGroupsPage /> : tab === "plans" ? <CoursePlansAdminPage /> : <TopicTestsPage />}
      </Suspense>
    </div>
  );
}
