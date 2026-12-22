import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, ClipboardCheck, Copy, Plus, Trash2 } from "lucide-react";
import {
  PURPOSE_LABEL, createTestPaper, deleteTestPaper, duplicateTestPaper, getHrStructure, levelLabel, listExamGradingQueue, listGradingQueue, listTestDepartments, listTestPapers, listTestResults,
  updateTestPaper,
  type ExamGradingQueueItem, type GradingQueueItem, type PaperPurpose, type PaperStatus, type TestDepartment, type TestPaper, type TestResult,
} from "../services/hrApi";
import { getUserRole } from "../services/auth";
import { hrPath } from "../services/subdomains";
import HrAssign from "./HrAssign";
import { GradingDialog, GradingList } from "./HrGrading";
import { ExamGradingDialog, ExamGradingList } from "./HrExamGrading";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const STATUS: Record<PaperStatus, { label: string; badge: string }> = {
  draft: { label: "Qoralama", badge: "bg-amber-50 text-amber-700" },
  published: { label: "Nashr qilingan", badge: "bg-green-50 text-green-700" },
  archived: { label: "Arxiv", badge: "bg-gray-100 text-gray-600" },
};
const FILTERS: Array<{ id: "" | PaperStatus; label: string }> = [
  { id: "", label: "Hammasi" }, { id: "published", label: "Nashr qilingan" }, { id: "draft", label: "Qoralama" }, { id: "archived", label: "Arxiv" },
];

/** HR: xodim testlari. Har bölim uchun bir nechta test (varaq): xodimga nashr qilinganlaridan biri tasodifiy tüşadi. */
export default function HrTestsPage() {
  const navigate = useNavigate();
  const isExaminer = getUserRole() === "examiner";
  const [tab, setTab] = useState<PaperPurpose | "assign" | "grading" | "results">(isExaminer ? "assign" : "hiring");
  const [departments, setDepartments] = useState<TestDepartment[]>([]);
  const [queue, setQueue] = useState<GradingQueueItem[]>([]);
  const [grading, setGrading] = useState<number | null>(null);
  const [examQueue, setExamQueue] = useState<ExamGradingQueueItem[]>([]);
  const [examGrading, setExamGrading] = useState<number | null>(null);
  const [departmentId, setDepartmentId] = useState<number | null>(null);
  const [status, setStatus] = useState<"" | PaperStatus>("");
  const [papers, setPapers] = useState<TestPaper[] | null>(null);
  const [results, setResults] = useState<TestResult[]>([]);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);

  const purpose: PaperPurpose | null = tab === "hiring" || tab === "periodic" ? tab : null;
  const load = useCallback(async () => {
    try {
      const [deps, list, waiting, exams] = await Promise.all([
        listTestDepartments(), purpose ? listTestPapers({ departmentId: departmentId ?? undefined, status: status || undefined, purpose }) : Promise.resolve(null), listGradingQueue(), listExamGradingQueue(),
      ]);
      setDepartments(deps); if (list) setPapers(list); setQueue(waiting); setExamQueue(exams); setError("");
    } catch (err) { setError((err as Error).message); }
  }, [departmentId, status, purpose]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (tab === "results") listTestResults().then(setResults).catch((err: Error) => setError(err.message)); }, [tab]);

  const act = async (job: () => Promise<unknown>) => { try { await job(); await load(); } catch (err) { setError((err as Error).message); } };
  const open = (id: number) => navigate(hrPath(`/tests/${id}`));

  return (
    <div>
      <PageHeader icon={<ClipboardCheck size={20} />} title="Testlar" description="Ishga qabul (sinov yakunida) va davriy testlar alohida. Xodimga bölimi va lavozimiga mos nashr qilingan testlardan biri tasodifiy tüşadi."
        actions={isExaminer ? undefined : <button type="button" className={primaryButton} onClick={() => setCreating(true)}><Plus size={16} />Yangi test</button>} />
      <ErrorNote message={error} />
      <div className="mb-4 flex gap-2" role="tablist">
        {([...(isExaminer ? [] : [["hiring", PURPOSE_LABEL.hiring], ["periodic", PURPOSE_LABEL.periodic]] as const), ["assign", "Imtihon boşlaş"], ["grading", "Baholaş"], ["results", "Natijalar"]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => { setTab(id); setPapers(null); }}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
            {label}{id === "grading" && queue.length + examQueue.length > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{queue.length + examQueue.length}</span>}
          </button>
        ))}
      </div>

      {purpose && (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => setDepartmentId(null)} className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${departmentId === null ? "bg-green-700 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>Hamma bölim</button>
            {departments.map((d) => (
              <button key={d.id} type="button" onClick={() => setDepartmentId(d.id)}
                className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${departmentId === d.id ? "bg-green-700 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
                {d.name}<span className="ml-1.5 opacity-70">{d[purpose]}</span>
              </button>
            ))}
          </div>
          <div className="mb-4 flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <button key={f.id || "all"} type="button" onClick={() => setStatus(f.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${status === f.id ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>{f.label}</button>
            ))}
          </div>
          {papers && papers.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">
              {departments.length === 0 ? "Avval xodim kartasida bölim qöşing." : `«${PURPOSE_LABEL[purpose]}» testlari yöq. «Yangi test» tugmasi bilan birinçisini tuzing.`}
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(papers ?? []).map((p) => (
                <article key={p.id} className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4">
                  <button type="button" className="text-left" onClick={() => open(p.id)}>
                    <span className="flex items-start justify-between gap-2">
                      <span className="font-semibold text-gray-900">{p.title}</span>
                      <Badge className={STATUS[p.status].badge}>{STATUS[p.status].label}</Badge>
                    </span>
                    <span className="mt-0.5 block text-sm text-gray-500">{p.departmentName}{p.positionName ? ` · ${p.positionName}` : ""}</span>
                    <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-700">
                      <span><b>{p.questions ?? 0}</b> savol</span>
                      {p.durationMin && <span><b>{p.durationMin}</b> daq</span>}
                      {p.passPercent && <span>o‘tiş <b>{p.passPercent}%</b></span>}
                    </span>
                    <span className="mt-1 block text-xs text-gray-500">
                      {p.taken ? `${p.taken} marta topşirilgan · o‘rtacha ${p.avgPercent}%` : "Hali topşirilmagan"}
                    </span>
                  </button>
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-gray-100 pt-3">
                    <button type="button" className={secondaryButton} onClick={() => open(p.id)}>Tahrirlaş</button>
                    <button type="button" className={secondaryButton} title="Nusxa" aria-label="Nusxa" onClick={() => void act(() => duplicateTestPaper(p.id))}><Copy size={15} /></button>
                    {p.status !== "archived"
                      ? <button type="button" className={secondaryButton} title="Arxivga" aria-label="Arxivga" onClick={() => void act(() => updateTestPaper(p.id, { status: "archived" }))}><Archive size={15} /></button>
                      : <button type="button" className={secondaryButton} title="Qoralamaga qaytariş" aria-label="Qaytariş" onClick={() => void act(() => updateTestPaper(p.id, { status: "draft" }))}><ArchiveRestore size={15} /></button>}
                    {p.status !== "published" && (
                      <button type="button" className={secondaryButton} title="Öçiriş" aria-label="Öçiriş"
                        onClick={() => { if (window.confirm(`«${p.title}» testini öçirasizmi? Savollar ham öçadi.`)) void act(() => deleteTestPaper(p.id)); }}><Trash2 size={15} /></button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "assign" && <HrAssign />}

      {tab === "grading" && <><GradingList queue={queue} onOpen={setGrading} /><ExamGradingList queue={examQueue} onOpen={setExamGrading} /></>}

      {tab === "results" && (
        results.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">Hali topşirilgan test yöq.</p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-gray-100 text-xs text-gray-500"><tr>
                <th className="px-4 py-3 font-semibold">Xodim</th><th className="px-3 py-3 font-semibold">Test</th><th className="px-3 py-3 font-semibold">Tür</th>
                <th className="px-3 py-3 text-right font-semibold">Natija</th><th className="px-3 py-3 font-semibold">Daraja</th><th className="px-3 py-3 font-semibold">Sana</th>
              </tr></thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.id} className="border-b border-gray-50 last:border-0">
                    <td className="px-4 py-3"><span className="block font-semibold text-gray-900">{r.employeeName}</span><span className="block text-xs text-gray-500">{r.departmentName}</span></td>
                    <td className="px-3 py-3 text-gray-700">{r.paperTitle ?? "—"}</td>
                    <td className="px-3 py-3 text-gray-700">{r.kind === "probation" ? "Yakuniy" : r.kind === "assigned" ? "Tayinlangan" : "Davriy"}</td>
                    <td className="px-3 py-3 text-right tabular-nums"><Badge className={r.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}>{r.percent}% · {r.correct}/{r.total}</Badge></td>
                    <td className="px-3 py-3 text-gray-700">{r.level ? levelLabel(r.level) : "—"}</td>
                    <td className="px-3 py-3 text-gray-500">{r.finishedAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {examGrading !== null && <ExamGradingDialog id={examGrading} onClose={() => setExamGrading(null)} onDone={() => { setExamGrading(null); void load(); }} />}
      {grading !== null && <GradingDialog id={grading} onClose={() => setGrading(null)} onDone={() => { setGrading(null); void load(); }} />}
      {creating && <CreateDialog departments={departments} initialDepartment={departmentId} initialPurpose={purpose ?? "hiring"} onClose={() => setCreating(false)}
        onCreated={(id) => { setCreating(false); open(id); }} />}
    </div>
  );
}

function CreateDialog({ departments, initialDepartment, initialPurpose, onClose, onCreated }: { departments: TestDepartment[]; initialDepartment: number | null; initialPurpose: PaperPurpose; onClose: () => void; onCreated: (id: number) => void }) {
  const [departmentId, setDepartmentId] = useState<number>(initialDepartment ?? departments[0]?.id ?? 0);
  const [purpose, setPurpose] = useState<PaperPurpose>(initialPurpose);
  const [positionId, setPositionId] = useState<number | null>(null);
  const [positions, setPositions] = useState<Array<{ id: number; departmentId: number; name: string }>>([]);
  useEffect(() => { getHrStructure().then((deps) => setPositions(deps.flatMap((d) => d.positions.map((p) => ({ ...p, departmentId: d.id }))))).catch(() => undefined); }, []);
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const r = await createTestPaper({ departmentId, title: title.trim(), purpose, positionId, durationMin: duration.trim() ? Number(duration) : null });
      onCreated(r.id);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <Dialog title="Yangi test" description="Savollarni keyingi oynada qöşasiz. Nashr qilingunça xodimlarga körinmaydi." onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Bölim</span>
        <select className={inputClass} value={departmentId} onChange={(e) => { setDepartmentId(Number(e.target.value)); setPositionId(null); }}>
          {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select></label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Maqsad</span>
          <select className={inputClass} value={purpose} onChange={(e) => setPurpose(e.target.value as PaperPurpose)}>
            <option value="hiring">Ishga qabul (sinov yakunida)</option><option value="periodic">Davriy (ishga kirgandan keyin)</option>
          </select></label>
        <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Kimga <span className="font-normal text-gray-400">(lavozim)</span></span>
          <select className={inputClass} value={positionId ?? ""} onChange={(e) => setPositionId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Bölimning hammasi</option>
            {positions.filter((p) => p.departmentId === departmentId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      </div>
      <label className="mt-3 block text-sm"><span className="mb-1 block font-medium text-gray-700">Test nomi</span>
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Ingliz tili — 1-test" required minLength={2} maxLength={160} autoFocus /></label>
      <label className="mt-3 block text-sm"><span className="mb-1 block font-medium text-gray-700">Vaqt <span className="font-normal text-gray-400">(daqiqa, ixtiyoriy)</span></span>
        <input className={inputClass} inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))} placeholder="Cheklovsiz" /></label>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={busy || !departmentId || title.trim().length < 2}>{busy ? "Yaratilmoqda…" : "Yaratiş"}</button>
      </div>
    </Dialog>
  );
}
