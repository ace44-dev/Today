import { NavLink } from "react-router-dom";
import { getAdminUser } from "../services/auth";
import { hrPath } from "../services/subdomains";
import PaperEditorPage from "../author/PaperEditorPage";
import PapersPage from "../author/PapersPage";
import { AuthorScopeContext } from "../author/authorScope";
import { usePaperPages } from "../author/paperPages";
import "../admin/manager-shell.css";
import "../admin/manager-glass.css";
import "../author/author.css";

const SCOPE = { audience: "staff" as const, base: hrPath("/").replace(/\/$/, "") };

/** HR: xodimlar uchun fan va til imtihonlari. Muallif paneli muharriri bilan bir xil, faqat xodim varaqlari ko'rinadi. */
export function StaffExamsPage() {
  const { pages } = usePaperPages();
  const role = getAdminUser()?.role;
  return (
    <AuthorScopeContext.Provider value={SCOPE}>
      <nav className="mb-4 flex flex-wrap gap-2" aria-label="Fanlar">
        {pages.map((page) => (
          <NavLink key={page.slug} to={`${SCOPE.base}/exams/${page.slug}`}
            className={({ isActive }) => `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold ${isActive ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
            <page.icon size={15} />{page.label}
          </NavLink>
        ))}
      </nav>
      {role === "examiner" && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">Imtihonchi varaqlarni ko‘ra oladi, tahrirlash HR uchun.</p>}
      <PapersPage />
    </AuthorScopeContext.Provider>
  );
}

export function StaffExamEditorPage() {
  return <AuthorScopeContext.Provider value={SCOPE}><PaperEditorPage /></AuthorScopeContext.Provider>;
}
