import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CircleHelp, FilePlus2, FileStack, LayoutDashboard } from "lucide-react";
import { getExamSubjects, getPapers, type ExamSubject, type PaperSummary } from "../services/academicApi";
import { isModuleSubdomain } from "../services/subdomains";
import { PageHeader } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import MyKpiCard from '../results/MyKpiCard';
import { KIND_LABEL, STATUS_LABEL } from "./authorUi";

export default function AuthorDashboard() {
  const base = isModuleSubdomain("author") ? "" : "/author";
  const [subjects, setSubjects] = useState<ExamSubject[] | null>(null);
  const [papers, setPapers] = useState<PaperSummary[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getExamSubjects(), getPapers()])
      .then(([s, p]) => { setSubjects(s); setPapers(p); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Ma’lumotni yuklab bo‘lmadi."));
  }, []);

  const notReady = (subjects ?? []).filter((s) => !s.ready);
  const kinds = Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[];
  const drafts = (papers ?? []).filter((p) => p.status === "draft");

  return (
    <div className="au-page">
      <MyKpiCard />
      <PageHeader icon={<LayoutDashboard size={24} />} title="Umumiy ko‘rinish" description="Qabul testi, mock, oraliq va yakuniy imtihon savollari shu yerda tayyorlanadi." />
      <ErrorNote message={error} />

      <div className="au-actions">
        <Link to={`${base}/papers?new=1`} className="au-action is-primary"><FilePlus2 size={20} /><div><b>Yangi imtihon varag‘i</b><span>Mock, oraliq yoki yakuniy imtihon</span></div><ArrowRight size={18} /></Link>
        <Link to={`${base}/placement`} className="au-action"><CircleHelp size={20} /><div><b>Qabul testi savollari</b><span>Daraja aniqlash: fan × 4 daraja × 10 savol</span></div><ArrowRight size={18} /></Link>
      </div>

      {notReady.length > 0 && (
        <div className="au-warn"><AlertTriangle size={18} /><div><b>Qabul testi tayyor emas</b><span>{notReady.map((s) => s.subject).join(", ")} fanlarida har darajada kamida 10 ta faol savol kerak.</span></div><Link to={`${base}/placement`}>Ko‘rish</Link></div>
      )}

      <section className="au-card">
        <div className="au-card-head"><div><h3>Imtihon varaqlari</h3><p>{papers ? `Jami ${papers.length} ta, shundan ${drafts.length} ta qoralama` : "Yuklanmoqda…"}</p></div><Link to={`${base}/papers`} className="au-link">Hammasi</Link></div>
        <div className="au-kinds">
          {kinds.map((kind) => {
            const list = (papers ?? []).filter((p) => p.kind === kind);
            return (
              <Link key={kind} to={`${base}/papers?kind=${kind}`} className="au-kind">
                <span>{KIND_LABEL[kind]}</span>
                <strong>{list.length}</strong>
                <small>{list.filter((p) => p.status === "published").length} ta nashr qilingan</small>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="au-card">
        <div className="au-card-head"><div><h3>Oxirgi o‘zgarishlar</h3><p>Eng so‘nggi tahrirlangan varaqlar</p></div></div>
        {papers && papers.length === 0 ? <p className="au-empty">Hali imtihon varag‘i yo‘q. «Yangi imtihon varag‘i» ni bosing.</p> : (
          <ul className="au-list">
            {(papers ?? []).slice(0, 6).map((p) => (
              <li key={p.id}><Link to={`${base}/papers/${p.id}`}><FileStack size={18} /><span><b>{p.title}</b><small>{KIND_LABEL[p.kind]} · {p.subject} · {p.questions} savol</small></span><em className={`au-status is-${p.status}`}>{STATUS_LABEL[p.status]}</em></Link></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
