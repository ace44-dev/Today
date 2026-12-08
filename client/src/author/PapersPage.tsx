import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Copy, Download, FilePlus2, FileStack, Trash2, Upload } from "lucide-react";
import { createPaper, deletePaper, duplicatePaper, getPapers, importPapers, setPaperStatus, type PaperKind, type PaperSummary } from "../services/academicApi";
import { isModuleSubdomain } from "../services/subdomains";
import { Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { KIND_LABEL, SAMPLE_PAPER, SKILL_LABEL, STATUS_LABEL } from "./authorUi";

const KINDS = Object.keys(KIND_LABEL) as PaperKind[];
const SUBJECT_HINTS = ["Ingliz tili", "IELTS", "Matematika", "Fizika", "Ona tili", "Kimyo", "Biologiya", "Tarix"];

export default function PapersPage() {
  const base = isModuleSubdomain("author") ? "" : "/author";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = (params.get("kind") as PaperKind | null) ?? "";
  const [papers, setPapers] = useState<PaperSummary[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [form, setForm] = useState({ kind: (kind || "mock") as PaperKind, title: "", subject: "", durationMin: "" });
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try { setPapers(await getPapers(kind ? { kind } : {})); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi."); }
  }, [kind]);
  useEffect(() => { void load(); }, [load]);

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const paper = await createPaper({ kind: form.kind, title: form.title, subject: form.subject, durationMin: form.durationMin ? Number(form.durationMin) : null, sections: [] });
      navigate(`${base}/papers/${paper.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Yaratib bo‘lmadi."); setBusy(false); }
  }

  async function act(run: () => Promise<unknown>, success: string) {
    setError(""); setNotice("");
    try { await run(); setNotice(success); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Amalni bajarib bo‘lmadi."); }
  }

  async function onImport(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await act(async () => {
      const result = await importPapers(file);
      if (result.failed) throw new Error(`${result.created} ta saqlandi, ${result.failed} ta xato: ${result.errors.join("; ")}`);
      setNotice(`${result.created} ta varaq qoralama sifatida import qilindi.`);
    }, "");
  }

  function downloadSample() {
    const blob = new Blob([JSON.stringify(SAMPLE_PAPER, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "imtihon-namuna.json";
    link.click();
    URL.revokeObjectURL(link.href);
  }

  const setKind = (value: string) => setParams(value ? { kind: value } : {});

  return (
    <div className="au-page">
      <PageHeader
        icon={<FileStack size={24} />}
        title="Imtihon varaqlari"
        description="Mock, oraliq (middle) va yakuniy imtihonlar. Ingliz tilida Listening, Reading, Writing va Speaking bo‘limlari bor."
        actions={<>
          <input ref={fileInput} type="file" accept=".json" className="hidden" onChange={(e) => void onImport(e)} />
          <button type="button" className={secondaryButton} onClick={downloadSample}><Download size={16} /> Namuna fayl</button>
          <button type="button" className={secondaryButton} onClick={() => fileInput.current?.click()}><Upload size={16} /> Fayldan yuklash</button>
          <button type="button" className={primaryButton} onClick={() => setCreating(true)}><FilePlus2 size={16} /> Yangi varaq</button>
        </>}
      />
      <ErrorNote message={error} />
      {notice && <p className="au-notice" role="status">{notice}</p>}

      <div className="au-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!kind} className={!kind ? "is-on" : ""} onClick={() => setKind("")}>Hammasi</button>
        {KINDS.map((k) => <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}
      </div>

      <div className="au-card is-flush">
        {!papers ? <p className="au-empty">Yuklanmoqda…</p> : papers.length === 0 ? (
          <EmptyState icon={<FileStack size={34} />} title="Imtihon varag‘i yo‘q" text="«Yangi varaq» ni bosing yoki tayyor JSON fayldan yuklang." />
        ) : (
          <ul className="au-papers">
            {papers.map((paper) => (
              <li key={paper.id}>
                <Link to={`${base}/papers/${paper.id}`} className="au-paper-main">
                  <span className="au-paper-kind">{KIND_LABEL[paper.kind]}</span>
                  <b>{paper.title}</b>
                  <small>{paper.subject}{paper.durationMin ? ` · ${paper.durationMin} daqiqa` : ""} · {paper.sections} bo‘lim · {paper.questions} savol · {paper.points} ball</small>
                  <span className="au-skills">{paper.skills.map((s) => <i key={s}>{SKILL_LABEL[s]}</i>)}</span>
                </Link>
                <em className={`au-status is-${paper.status}`}>{STATUS_LABEL[paper.status]}</em>
                <div className="au-row-actions">
                  {paper.status === "draft" && <button type="button" className={secondaryButton} onClick={() => void act(() => setPaperStatus(paper.id, "published"), "Varaq nashr qilindi.")}>Nashr qilish</button>}
                  {paper.status === "published" && <button type="button" className={secondaryButton} onClick={() => void act(() => setPaperStatus(paper.id, "draft"), "Qoralamaga qaytarildi.")}>Qoralamaga</button>}
                  <button type="button" className="au-icon-btn" title="Nusxa olish" aria-label="Nusxa olish" onClick={() => void act(() => duplicatePaper(paper.id), "Nusxa yaratildi.")}><Copy size={16} /></button>
                  <button type="button" className="au-icon-btn is-danger" title="O‘chirish" aria-label="O‘chirish" onClick={() => { if (window.confirm(`“${paper.title}” varag‘ini o‘chirasizmi?`)) void act(() => deletePaper(paper.id), "Varaq o‘chirildi."); }}><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {creating && (
        <Dialog title="Yangi imtihon varag‘i" description="Keyin bo‘limlar va savollarni tahrirlash oynasida qo‘shasiz." onClose={() => setCreating(false)} onSubmit={create}>
          <div className="au-form">
            <label>Imtihon turi
              <select className={inputClass} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PaperKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </label>
            <label>Nomi<input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Masalan: IELTS Mock 1" required minLength={2} autoFocus /></label>
            <label>Fan<input className={inputClass} list="au-subjects" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Masalan: Ingliz tili" required minLength={2} /></label>
            <datalist id="au-subjects">{SUBJECT_HINTS.map((s) => <option key={s} value={s} />)}</datalist>
            <label>Umumiy davomiylik, daqiqa (ixtiyoriy)<input className={inputClass} type="number" min={1} max={600} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} /></label>
          </div>
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setCreating(false)}>Bekor qilish</button><button type="submit" className={primaryButton} disabled={busy}>{busy ? "Yaratilmoqda…" : "Yaratish va tahrirlash"}</button></div>
        </Dialog>
      )}
    </div>
  );
}
