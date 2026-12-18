import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CircleHelp, FileStack, LayoutDashboard } from "lucide-react";
import { getExamSubjects, getPapers, type ExamSubject, type PaperSummary } from "../services/academicApi";
import { isModuleSubdomain } from "../services/subdomains";
import { PageHeader } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import MyKpiCard from '../results/MyKpiCard';
import { STATUS_LABEL, KIND_LABEL } from "./authorUi";
import { pageOfPaper, paperPath, usePaperPages } from "./paperPages";

export default function AuthorDashboard() {
  const base = isModuleSubdomain("author") ? "" : "/author";
  const { pages } = usePaperPages();
  const [subjects, setSubjects] = useState<ExamSubject[] | null>(null);
  const [papers, setPapers] = useState<PaperSummary[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getExamSubjects(), getPapers()])
      .then(([s, p]) => { setSubjects(s); setPapers(p); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Ma’lumotni yuklab bölmadi."));
  }, []);

  const notReady = (subjects ?? []).filter((s) => !s.ready);
  const drafts = (papers ?? []).filter((p) => p.status === "draft");

  return (
    <div className="au-page">
      <MyKpiCard />
      <PageHeader icon={<LayoutDashboard size={24} />} title="Umumiy köriniş" description="Qabul testi, mock, oraliq va yakuniy imtihon savollari şu yerda tayyorlanadi." />
      <ErrorNote message={error} />

      <div className="au-actions">
        <Link to={`${base}/placement`} className="au-action"><CircleHelp size={20} /><div><b>Qabul testi savollari</b><span>Daraja aniqlaş: fan × 3 bosqiç × 15 savol</span></div><ArrowRight size={18} /></Link>
      </div>

      {notReady.length > 0 && (
        <div className="au-warn"><AlertTriangle size={18} /><div><b>Qabul testi tayyor emas</b><span>{notReady.map((s) => s.subject).join(", ")} fanlarida har bosqichda kamida 5 ta faol savol kerak (test shu bankdan 15 tagacha savol oladi).</span></div><Link to={`${base}/placement`}>Köriş</Link></div>
      )}

      <section className="au-card">
        <div className="au-card-head"><div><h3>Fanlar böyiça imtihon varaqlari</h3><p>{papers ? `Jami ${papers.length} ta varaq, şundan ${drafts.length} ta qoralama` : "Yuklanmoqda…"}</p></div></div>
        <div className="au-kinds">
          {pages.map((page) => {
            const list = (papers ?? []).filter((p) => pageOfPaper(p)?.slug === page.slug);
            const Icon = page.icon;
            return (
              <Link key={page.slug} to={`${base}/exams/${page.slug}`} className="au-kind">
                <span><Icon size={14} aria-hidden /> {page.label}</span>
                <strong>{list.length}</strong>
                <small>{list.filter((p) => p.status === "published").length} ta naşr qilingan</small>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="au-card">
        <div className="au-card-head"><div><h3>Oxirgi özgarişlar</h3><p>Eng sönggi tahrirlangan varaqlar</p></div></div>
        {papers && papers.length === 0 ? <p className="au-empty">Hali imtihon varaği yöq. Çap menyudan imtihon turini tanlab, «Yangi varaq» ni bosing.</p> : (
          <ul className="au-list">
            {(papers ?? []).slice(0, 6).map((p) => (
              <li key={p.id}><Link to={paperPath(base, p)}><FileStack size={18} /><span><b>{p.title}</b><small>{KIND_LABEL[p.kind]} · {p.subject} · {p.questions} savol</small></span><em className={`au-status is-${p.status}`}>{STATUS_LABEL[p.status]}</em></Link></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
