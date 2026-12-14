import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Copy, Download, FilePlus2, FileStack, FileText, LoaderCircle, Sparkles, Trash2, Upload } from "lucide-react";
import { createPaper, deletePaper, duplicatePaper, getPapers, importPapers, importPaperPdf, setPaperStatus, type PaperKind, type PaperSummary } from "../services/academicApi";
import { isModuleSubdomain } from "../services/subdomains";
import { Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { KIND_LABEL, SAMPLE_PAPER, SKILL_LABEL, STATUS_LABEL } from "./authorUi";
import { EXAM_SUBJECTS, PAPER_TEMPLATES, templateById } from "./paperTemplates";
import { pageBySlug, type PaperPage } from "./paperPages";

const KINDS = Object.keys(KIND_LABEL) as PaperKind[];

/** Tanlangan shablonga mos fan va davomiylik: bitta fanli shablonda fan o'zi tanlanadi. */
function withTemplate(templateId: string, subject: string, durationMin: string) {
  const chosen = templateById(templateId);
  const subjects: readonly string[] = chosen?.subjects ?? EXAM_SUBJECTS;
  return {
    templateId,
    subject: subjects.length === 1 ? subjects[0] : subjects.includes(subject) ? subject : "",
    durationMin: chosen?.durationMin ? String(chosen.durationMin) : durationMin,
  };
}

/** `/papers` (hammasi) va `/exams/:slug` (tur sahifalari) uchun bitta ro'yxat. */
export default function PapersPage() {
  const { slug } = useParams();
  const page = pageBySlug(slug);
  const base = isModuleSubdomain("author") ? "" : "/author";
  if (slug && !page) return <Navigate to={`${base}/papers`} replace />;
  return <PapersList key={slug ?? "all"} page={page} />;
}

function PapersList({ page }: { page: PaperPage | null }) {
  const base = isModuleSubdomain("author") ? "" : "/author";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = params.get("kind") ?? "";
  const templates = page ? PAPER_TEMPLATES.filter((item) => page.formats.includes(item.id)) : PAPER_TEMPLATES;
  const firstTemplate = page ? (templates[0]?.id ?? "") : "";
  const [papers, setPapers] = useState<PaperSummary[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [form, setForm] = useState({ kind: (kind || "mock") as PaperKind, title: "", ...withTemplate(firstTemplate, "", "") });
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfForm, setPdfForm] = useState({ kind: "mock" as PaperKind, title: "", ...withTemplate(firstTemplate, "", "") });
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const formatFilter = page ? page.formats.join(",") : "";

  async function load() {
    try { setPapers(await getPapers({ kind: kind || undefined, format: formatFilter })); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi."); }
  }
  useEffect(() => { void load(); }, [kind, formatFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  // PDF qayta ishlanayotgan varaqlar bo'lsa, holatni har 4 soniyada yangilab turamiz.
  const processing = papers?.some((paper) => paper.importStatus === "processing") ?? false;
  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => { void load(); }, 4000);
    return () => window.clearInterval(timer);
  }, [processing, kind, formatFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  async function uploadPdf(event: FormEvent) {
    event.preventDefault();
    if (!pdfFile) { setPdfError("PDF faylni tanlang."); return; }
    setPdfBusy(true); setPdfError("");
    try {
      const result = await importPaperPdf(pdfFile, { title: pdfForm.title.trim() || pdfFile.name.replace(/\.pdf$/i, ""), subject: pdfForm.subject, kind: pdfForm.kind, format: pdfForm.templateId || undefined });
      setPdfOpen(false); setPdfFile(null); setPdfForm({ kind: "mock", title: "", ...withTemplate(firstTemplate, "", "") });
      setNotice(`PDF qabul qilindi (${result.pages} sahifa). AI savollarni o‘qimoqda, tugagach varaq qoralama bo‘lib chiqadi.`);
      await load();
    } catch (cause) { setPdfError(cause instanceof Error ? cause.message : "PDF yuklab bo‘lmadi."); }
    finally { setPdfBusy(false); }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const chosen = templateById(form.templateId);
      const paper = await createPaper({
        kind: form.kind, format: chosen?.id ?? null, title: form.title, subject: form.subject,
        durationMin: form.durationMin ? Number(form.durationMin) : null, sections: chosen ? chosen.sections() : [],
      });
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
  const showTemplateSelect = !page || templates.length > 1;
  const subjectsFor = (templateId: string): readonly string[] => templateById(templateId)?.subjects ?? EXAM_SUBJECTS;
  const PageIcon = page?.icon ?? FileStack;
  /** Bir sahifada bir necha shablon bo'lsa (SAT) yoki hammasi ko'rinsa, har varaqda shablon nomi chiqadi. */
  const showFormat = !page || page.formats.length > 1;

  return (
    <div className="au-page">
      <PageHeader
        icon={<PageIcon size={24} />}
        title={page?.label ?? "Barcha imtihon varaqlari"}
        description={page?.description ?? "Mock, oraliq (middle) va yakuniy imtihonlar, barcha turlari birga. Tur bo‘yicha sahifalar chap menyuda."}
        actions={<>
          {!page && <input ref={fileInput} type="file" accept=".json" className="hidden" onChange={(e) => void onImport(e)} />}
          <button type="button" className={secondaryButton} onClick={() => { setPdfError(""); setPdfOpen(true); }}><Sparkles size={16} /> PDF dan yuklash (AI)</button>
          {!page && <button type="button" className={secondaryButton} onClick={downloadSample}><Download size={16} /> Namuna fayl</button>}
          {!page && <button type="button" className={secondaryButton} onClick={() => fileInput.current?.click()}><Upload size={16} /> Fayldan yuklash</button>}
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
          <EmptyState icon={<PageIcon size={34} />} title="Imtihon varag‘i yo‘q" text={page ? "«Yangi varaq» ni bosing. Bo‘limlar shablondan tayyor bo‘ladi." : "«Yangi varaq» ni bosing yoki tayyor JSON fayldan yuklang."} />
        ) : (
          <ul className="au-papers">
            {papers.map((paper) => (
              <li key={paper.id}>
                <Link to={`${base}/papers/${paper.id}`} className="au-paper-main">
                  <span className="au-paper-kind">{KIND_LABEL[paper.kind]}</span>
                  <b>{paper.title}</b>
                  <small>{showFormat && templateById(paper.format) ? `${templateById(paper.format)?.label} · ` : ""}{paper.subject}{paper.durationMin ? ` · ${paper.durationMin} daqiqa` : ""} · {paper.sections} bo‘lim · {paper.questions} savol · {paper.points} ball</small>
                  <span className="au-skills">{paper.skills.map((s) => <i key={s}>{SKILL_LABEL[s]}</i>)}</span>
                  {paper.importStatus === "processing" && <span className="au-import is-processing"><LoaderCircle size={14} className="au-spin" /> AI o‘qimoqda… {paper.importProgress}</span>}
                  {paper.importStatus === "failed" && <span className="au-import is-failed">PDF o‘qilmadi: {paper.importError}</span>}
                  {paper.importStatus === "done" && paper.importError && <span className="au-import is-failed">{paper.importError}</span>}
                  {paper.importStatus !== "processing" && (paper.reviewCount ?? 0) > 0 && <span className="au-import is-review"><FileText size={14} /> {paper.reviewCount} ta savol tekshirilishi kerak</span>}
                </Link>
                <em className={`au-status is-${paper.status}`}>{STATUS_LABEL[paper.status]}</em>
                <div className="au-row-actions">
                  {paper.status === "draft" && <button type="button" className={secondaryButton} disabled={paper.importStatus === "processing"} onClick={() => void act(() => setPaperStatus(paper.id, "published"), "Varaq nashr qilindi.")}>Nashr qilish</button>}
                  {paper.status === "published" && <button type="button" className={secondaryButton} onClick={() => void act(() => setPaperStatus(paper.id, "draft"), "Qoralamaga qaytarildi.")}>Qoralamaga</button>}
                  <button type="button" className="au-icon-btn" title="Nusxa olish" aria-label="Nusxa olish" onClick={() => void act(() => duplicatePaper(paper.id), "Nusxa yaratildi.")}><Copy size={16} /></button>
                  <button type="button" className="au-icon-btn is-danger" title="O‘chirish" aria-label="O‘chirish" onClick={() => { if (window.confirm(`“${paper.title}” varag‘ini o‘chirasizmi?`)) void act(() => deletePaper(paper.id), "Varaq o‘chirildi."); }}><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pdfOpen && (
        <Dialog title="PDF dan savollar yuklash (AI)" description="AI savollarni o‘qib qoralama varaq yaratadi. Savollar sariq belgilanadi: avval tekshirib «Tasdiqlash» ni bosasiz, shundan keyingina nashr qilinadi." onClose={() => { if (!pdfBusy) setPdfOpen(false); }} onSubmit={uploadPdf}>
          <div className="au-form">
            <label>PDF fayl (20 MB gacha, 30 sahifagacha)
              <input className={inputClass} type="file" accept="application/pdf,.pdf" onChange={(e) => { const file = e.target.files?.[0] ?? null; setPdfFile(file); if (file && !pdfForm.title) setPdfForm((f) => ({ ...f, title: file.name.replace(/\.pdf$/i, "") })); }} required />
            </label>
            <label>Imtihon turi
              <select className={inputClass} value={pdfForm.kind} onChange={(e) => setPdfForm({ ...pdfForm, kind: e.target.value as PaperKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </label>
            <label>Nomi<input className={inputClass} value={pdfForm.title} onChange={(e) => setPdfForm({ ...pdfForm, title: e.target.value })} placeholder="Masalan: Matematika Mock 1" /></label>
            {showTemplateSelect && (
              <label>Shablon
                <select className={inputClass} value={pdfForm.templateId} onChange={(e) => setPdfForm({ ...pdfForm, ...withTemplate(e.target.value, pdfForm.subject, pdfForm.durationMin) })}>
                  {!page && <option value="">Aniqlanmagan (faqat «Barcha varaqlar» da ko‘rinadi)</option>}
                  {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
            <label>Fan<select className={inputClass} value={pdfForm.subject} onChange={(e) => setPdfForm({ ...pdfForm, subject: e.target.value })} required><option value="">Fanni tanlang</option>{subjectsFor(pdfForm.templateId).map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></label>
          </div>
          <p className="au-hint">Faqat matni bor PDF o‘qiladi. Rasm yoki skaner qilingan PDF hozircha o‘qilmaydi. To‘g‘ri javoblar PDF da bo‘lmasa, AI o‘zi hisoblaydi va savol «tekshirilsin» bo‘lib qoladi.</p>
          {pdfError && <p className="au-field-error" role="alert">{pdfError}</p>}
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setPdfOpen(false)} disabled={pdfBusy}>Bekor qilish</button><button type="submit" className={primaryButton} disabled={pdfBusy}>{pdfBusy ? "Yuklanmoqda…" : "Yuklash va o‘qish"}</button></div>
        </Dialog>
      )}

      {creating && (
        <Dialog title={page ? `Yangi varaq: ${page.label}` : "Yangi imtihon varag‘i"} description="Keyin bo‘limlar va savollarni tahrirlash oynasida qo‘shasiz." onClose={() => setCreating(false)} onSubmit={create}>
          <div className="au-form">
            <label>Imtihon turi
              <select className={inputClass} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PaperKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </label>
            <label>Nomi<input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Masalan: IELTS Mock 1" required minLength={2} autoFocus /></label>
            {showTemplateSelect && (
              <label>Shablon
                <select className={inputClass} value={form.templateId} onChange={(e) => setForm({ ...form, ...withTemplate(e.target.value, form.subject, form.durationMin) })}>
                  {!page && <option value="">Bo‘sh varaq (bo‘limlarni o‘zim qo‘shaman)</option>}
                  {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
            {templateById(form.templateId) && <p className="au-hint">{templateById(form.templateId)?.hint}</p>}
            <label>Fan<select className={inputClass} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required><option value="">Fanni tanlang</option>{subjectsFor(form.templateId).map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></label>
            <label>Umumiy davomiylik, daqiqa (ixtiyoriy)<input className={inputClass} type="number" min={1} max={600} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} /></label>
          </div>
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setCreating(false)}>Bekor qilish</button><button type="submit" className={primaryButton} disabled={busy}>{busy ? "Yaratilmoqda…" : "Yaratish va tahrirlash"}</button></div>
        </Dialog>
      )}
    </div>
  );
}
