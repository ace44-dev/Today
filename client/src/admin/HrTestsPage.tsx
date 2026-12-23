import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Archive, ArchiveRestore, ClipboardCheck, Copy, Plus, Trash2 } from "lucide-react";
import {
  PURPOSE_LABEL, createTestPaper, deleteTestPaper, duplicateTestPaper, getHrStructure, listGradingQueue, listTestDepartments, listTestPapers,
  updateTestPaper,
  type GradingQueueItem, type HrDepartment, type PaperPurpose, type PaperStatus, type TestDepartment, type TestPaper,
} from "../services/hrApi";
import { hrPath } from "../services/subdomains";
import HrAssign from "./HrAssign";
import { GradingDialog, GradingList } from "./HrGrading";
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

type Scope = { depId: number | null; posId: number | null };
const PURPOSES: PaperPurpose[] = ["hiring", "periodic"];

/**
 * HR: xodim testlari, lavozim bo‘yiça. Chapda bölim va lavozimlar (har birida nechta nashr qilingan test bor), o‘ngda tanlangan
 * lavozimning ikki bölimi: Ishga qabul va Davriy. Lavozimga alohida test bölmasa, bölimning umumiy testi tüşadi.
 */
export default function HrTestsPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<"positions" | "assign" | "grading">("positions");
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [departments, setDepartments] = useState<TestDepartment[]>([]);
  const [papers, setPapers] = useState<TestPaper[] | null>(null);
  const [queue, setQueue] = useState<GradingQueueItem[]>([]);
  const [grading, setGrading] = useState<number | null>(null);
  const [scope, setScope] = useState<Scope>({ depId: null, posId: null });
  const [status, setStatus] = useState<"" | PaperStatus>("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState<{ purpose: PaperPurpose } | null>(null);

  const load = useCallback(async () => {
    try {
      const [struct, deps, list, waiting] = await Promise.all([getHrStructure(), listTestDepartments(), listTestPapers({}), listGradingQueue()]);
      setStructure(struct); setDepartments(deps); setPapers(list); setQueue(waiting); setError("");
      setScope((cur) => (cur.depId === null && struct[0] ? { depId: struct[0].id, posId: null } : cur));
    } catch (err) { setError((err as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (job: () => Promise<unknown>) => { try { await job(); await load(); } catch (err) { setError((err as Error).message); } };
  const open = (id: number) => navigate(hrPath(`/tests/${id}`));

  /** Lavozim uchun amal qiladigan nashr qilingan testlar: o‘z testi yoki bölimning umumiy testi. */
  const covers = (depId: number, posId: number | null, purpose: PaperPurpose) =>
    (papers ?? []).filter((p) => p.departmentId === depId && p.purpose === purpose && p.status === "published" && (p.positionId === null || p.positionId === posId)).length;

  const dep = structure.find((d) => d.id === scope.depId) ?? null;
  const pos = dep?.positions.find((p) => p.id === scope.posId) ?? null;
  const scopeName = dep ? (pos ? `${dep.name} · ${pos.name}` : `${dep.name} (butun bölim)`) : "";
  const visible = (purpose: PaperPurpose) => (papers ?? []).filter((p) => p.departmentId === scope.depId && p.purpose === purpose
    && (!status || p.status === status) && (scope.posId === null ? p.positionId === null : p.positionId === scope.posId || p.positionId === null));

  return (
    <div>
      <PageHeader icon={<ClipboardCheck size={20} />} title="Sinov testlari" description="Har lavozim uchun ikki xil test: ishga qabul (sinov yakunida) va davriy. Xodimga lavozimiga mos nashr qilingan testlardan biri tasodifiy tüşadi."
        actions={tab === "positions" && dep ? <button type="button" className={primaryButton} onClick={() => setCreating({ purpose: "hiring" })}><Plus size={16} />Yangi test</button> : undefined} />
      <ErrorNote message={error} />
      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {([["positions", "Lavozimlar"], ["assign", "Tayinlaş"], ["grading", "Baholaş"]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} type="button" onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {label}{id === "grading" && queue.length > 0 && <span className="ml-1.5 rounded-full bg-amber-400 px-1.5 text-xs text-gray-900">{queue.length}</span>}
          </button>
        ))}
      </div>

      {tab === "positions" && (structure.length === 0 && papers ? (
        <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">Avval Sozlamalarda yoki xodim kartasida bölim va lavozim qöşing.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
          <nav aria-label="Bölim va lavozimlar" className="space-y-3 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
            {structure.map((d) => (
              <section key={d.id} className="rounded-2xl border border-gray-200 bg-white p-2">
                <button type="button" onClick={() => setScope({ depId: d.id, posId: null })}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold ${scope.depId === d.id && scope.posId === null ? "bg-green-700 text-white" : "text-gray-900 hover:bg-gray-50"}`}>
                  <span>{d.name}</span>
                  <span className="text-xs opacity-80">{departments.find((x) => x.id === d.id)?.published ?? 0} nashr</span>
                </button>
                {d.positions.map((p) => {
                  const on = scope.depId === d.id && scope.posId === p.id;
                  const missing = PURPOSES.filter((k) => covers(d.id, p.id, k) === 0);
                  return (
                    <button key={p.id} type="button" onClick={() => setScope({ depId: d.id, posId: p.id })}
                      className={`mt-1 flex w-full items-center justify-between rounded-xl px-3 py-1.5 pl-6 text-left text-sm ${on ? "bg-green-50 font-semibold text-green-800" : "text-gray-700 hover:bg-gray-50"}`}>
                      <span>{p.name}</span>
                      {missing.length > 0 && (
                        <span title={`Test yöq: ${missing.map((k) => PURPOSE_LABEL[k]).join(", ")}`} className="rounded-full bg-red-50 px-1.5 text-xs font-semibold text-red-600">
                          {missing.length === 2 ? "test yöq" : missing[0] === "hiring" ? "qabul yöq" : "davriy yöq"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </section>
            ))}
          </nav>

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-gray-900">{scopeName}</h2>
              <div className="flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                  <button key={f.id || "all"} type="button" onClick={() => setStatus(f.id)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${status === f.id ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>{f.label}</button>
                ))}
              </div>
            </div>
            {PURPOSES.map((purpose) => {
              const list = visible(purpose);
              return (
                <section key={purpose} className="mb-6">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-700">{PURPOSE_LABEL[purpose]}</h3>
                    <button type="button" className={secondaryButton} onClick={() => setCreating({ purpose })}><Plus size={14} />Test qöşiş</button>
                  </div>
                  {list.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
                      {pos ? `«${pos.name}» lavozimi uchun ${PURPOSE_LABEL[purpose].toLowerCase()} testi yöq.` : `Bu bölim uchun ${PURPOSE_LABEL[purpose].toLowerCase()} testi yöq.`}
                    </p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                      {list.map((p) => <PaperCard key={p.id} paper={p} general={scope.posId !== null && p.positionId === null} onOpen={open} onAct={act} />)}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>
      ))}

      {tab === "assign" && <HrAssign />}

      {tab === "grading" && <GradingList queue={queue} onOpen={setGrading} />}

      {grading !== null && <GradingDialog id={grading} onClose={() => setGrading(null)} onDone={() => { setGrading(null); void load(); }} />}
      {creating && <CreateDialog departments={departments} initialDepartment={scope.depId} initialPosition={scope.posId} initialPurpose={creating.purpose} onClose={() => setCreating(null)}
        onCreated={(id) => { setCreating(null); open(id); }} />}
    </div>
  );
}

function PaperCard({ paper: p, general, onOpen, onAct }: { paper: TestPaper; general: boolean; onOpen: (id: number) => void; onAct: (job: () => Promise<unknown>) => Promise<void> }) {
  return (
    <article className="flex flex-col rounded-2xl border border-gray-200 bg-white p-4">
      <button type="button" className="text-left" onClick={() => onOpen(p.id)}>
        <span className="flex items-start justify-between gap-2">
          <span className="font-semibold text-gray-900">{p.title}</span>
          <Badge className={STATUS[p.status].badge}>{STATUS[p.status].label}</Badge>
        </span>
        <span className="mt-0.5 block text-sm text-gray-500">{general ? "Butun bölim uchun umumiy" : p.positionName ?? "Butun bölim"}</span>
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
        <button type="button" className={secondaryButton} onClick={() => onOpen(p.id)}>Tahrirlaş</button>
        <button type="button" className={secondaryButton} title="Nusxa" aria-label="Nusxa" onClick={() => void onAct(() => duplicateTestPaper(p.id))}><Copy size={15} /></button>
        {p.status !== "archived"
          ? <button type="button" className={secondaryButton} title="Arxivga" aria-label="Arxivga" onClick={() => void onAct(() => updateTestPaper(p.id, { status: "archived" }))}><Archive size={15} /></button>
          : <button type="button" className={secondaryButton} title="Qoralamaga qaytariş" aria-label="Qaytariş" onClick={() => void onAct(() => updateTestPaper(p.id, { status: "draft" }))}><ArchiveRestore size={15} /></button>}
        {p.status !== "published" && (
          <button type="button" className={secondaryButton} title="Öçiriş" aria-label="Öçiriş"
            onClick={() => { if (window.confirm(`«${p.title}» testini öçirasizmi? Savollar ham öçadi.`)) void onAct(() => deleteTestPaper(p.id)); }}><Trash2 size={15} /></button>
        )}
      </div>
    </article>
  );
}

function CreateDialog({ departments, initialDepartment, initialPosition, initialPurpose, onClose, onCreated }: { departments: TestDepartment[]; initialDepartment: number | null; initialPosition: number | null; initialPurpose: PaperPurpose; onClose: () => void; onCreated: (id: number) => void }) {
  const [departmentId, setDepartmentId] = useState<number>(initialDepartment ?? departments[0]?.id ?? 0);
  const [purpose, setPurpose] = useState<PaperPurpose>(initialPurpose);
  const [positionId, setPositionId] = useState<number | null>(initialPosition);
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
