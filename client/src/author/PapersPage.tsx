import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Copy, FilePlus2, FileText, LoaderCircle, Search, Sparkles, Trash2 } from "lucide-react";
import { uploadFile, UPLOAD_LIMIT_MB } from "../services/siteApi";
import { createPaper, deletePaper, duplicatePaper, getPapers, importPaperPdf, setPaperStatus, type PaperKind, type PaperStatus, type PaperSummary } from "../services/academicApi";
import { isModuleSubdomain } from "../services/subdomains";
import { Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { KIND_LABEL, SKILL_LABEL, STATUS_LABEL } from "./authorUi";
import { PAPER_TEMPLATES, templateById } from "./paperTemplates";
import { PAPER_PAGES, pageBySlug, type PaperPage } from "./paperPages";

const KINDS = Object.keys(KIND_LABEL) as PaperKind[];

/** Tanlangan shablonga mos davomiylik (fan sahifadan olinadi, tanlanmaydi). */
function withTemplate(templateId: string, durationMin: string) {
  const chosen = templateById(templateId);
  return { templateId, durationMin: chosen?.durationMin ? String(chosen.durationMin) : durationMin };
}

/** `/exams/:slug`: har imtihon turi o'z sahifasiga ega. Noma'lum manzil birinchi sahifaga yo'naltiriladi. */
export default function PapersPage() {
  const { slug } = useParams();
  const page = pageBySlug(slug);
  const base = isModuleSubdomain("author") ? "" : "/author";
  if (!page) return <Navigate to={`${base}/exams/${PAPER_PAGES[0].slug}`} replace />;
  return <PapersList key={slug} page={page} />;
}

function PapersList({ page }: { page: PaperPage }) {
  const base = isModuleSubdomain("author") ? "" : "/author";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = params.get("kind") ?? "";
  const templates = PAPER_TEMPLATES.filter((item) => page.formats.includes(item.id));
  const firstTemplate = templates[0]?.id ?? "";
  const [papers, setPapers] = useState<PaperSummary[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [form, setForm] = useState({ kind: (kind || "mock") as PaperKind, title: "", ...withTemplate(firstTemplate, "") });
  const [busy, setBusy] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfForm, setPdfForm] = useState({ kind: "mock" as PaperKind, title: "", ...withTemplate(firstTemplate, "") });
  const [pdfAudio, setPdfAudio] = useState<File[]>([]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const formatFilter = page.formats.join(",");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | PaperStatus>("active");
  const [formatChoice, setFormatChoice] = useState("");
  const [sort, setSort] = useState<"updated" | "title" | "questions">("updated");

  async function load() {
    try { setPapers(await getPapers({ kind: kind || undefined, format: formatChoice || formatFilter, subject: page.subject })); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi."); }
  }
  useEffect(() => { void load(); }, [kind, formatFilter, formatChoice]); // eslint-disable-line react-hooks/exhaustive-deps

  // PDF qayta ishlanayotgan varaqlar bo'lsa, holatni har 4 soniyada yangilab turamiz.
  const processing = papers?.some((paper) => paper.importStatus === "processing") ?? false;
  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => { void load(); }, 4000);
    return () => window.clearInterval(timer);
  }, [processing, kind, formatFilter, formatChoice]); // eslint-disable-line react-hooks/exhaustive-deps

  async function uploadPdf(event: FormEvent) {
    event.preventDefault();
    if (!pdfFile) { setPdfError("PDF faylni tanlang."); return; }
    const tooBig = pdfAudio.find((file) => file.size > UPLOAD_LIMIT_MB.audio * 1024 * 1024);
    if (tooBig) { setPdfError(`«${tooBig.name}» ${UPLOAD_LIMIT_MB.audio} MB dan katta.`); return; }
    setPdfBusy(true); setPdfError("");
    try {
      const audioUrls: string[] = [];
      for (const file of pdfAudio) audioUrls.push((await uploadFile("audio", file)).url);
      const result = await importPaperPdf(pdfFile, { audioUrls, title: pdfForm.title.trim() || pdfFile.name.replace(/\.pdf$/i, ""), subject: page.subject, kind: pdfForm.kind, format: pdfForm.templateId || undefined });
      setPdfOpen(false); setPdfFile(null); setPdfAudio([]); setPdfForm({ kind: "mock", title: "", ...withTemplate(firstTemplate, "") });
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
        kind: form.kind, format: chosen?.id ?? null, title: form.title, subject: page.subject,
        durationMin: form.durationMin ? Number(form.durationMin) : null, sections: chosen ? chosen.sections(page.subject) : [],
      });
      navigate(`${base}/exams/${page.slug}/${paper.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Yaratib bo‘lmadi."); setBusy(false); }
  }

  async function act(run: () => Promise<unknown>, success: string) {
    setError(""); setNotice("");
    try { await run(); setNotice(success); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Amalni bajarib bo‘lmadi."); }
  }

  async function removeEmptyDrafts() {
    if (emptyDrafts.length === 0) return;
    if (!window.confirm(`${emptyDrafts.length} ta bo‘sh qoralama varaq o‘chiriladi (savoli yo‘q). Davom etasizmi?`)) return;
    await act(async () => { for (const paper of emptyDrafts) await deletePaper(paper.id); }, `${emptyDrafts.length} ta bo‘sh varaq o‘chirildi.`);
  }

  const setKind = (value: string) => setParams(value ? { kind: value } : {});
  const showTemplateSelect = templates.length > 1;
  const PageIcon = page.icon;
  /** Bir sahifada bir necha shablon bo'lsa (SAT) yoki hammasi ko'rinsa, har varaqda shablon nomi chiqadi. */
  const showFormat = page.formats.length > 1;

  const counts = useMemo(() => {
    const list = papers ?? [];
    return { active: list.filter((paper) => paper.status !== "archived").length, draft: list.filter((paper) => paper.status === "draft").length, published: list.filter((paper) => paper.status === "published").length, archived: list.filter((paper) => paper.status === "archived").length };
  }, [papers]);
  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return (papers ?? [])
      .filter((paper) => (statusFilter === "active" ? paper.status !== "archived" : paper.status === statusFilter))
      .filter((paper) => !needle || paper.title.toLowerCase().includes(needle))
      .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title, "uz") : sort === "questions" ? b.questions - a.questions : b.updatedAt.localeCompare(a.updatedAt));
  }, [papers, search, statusFilter, sort]);
  const filtering = search.trim() !== "" || statusFilter !== "active" || formatChoice !== "";
  const total = papers?.length ?? 0;
  /** Qidiruv va saralash faqat ro'yxat uzun bo'lganda kerak; format tanlovi esa bir necha format haqiqatan bor bo'lsa. */
  const manyPapers = total > 6;
  const formatsPresent = new Set((papers ?? []).map((paper) => paper.format ?? "")).size > 1;
  const isEmptyDraft = (paper: PaperSummary) => paper.status === "draft" && paper.questions === 0 && paper.importStatus !== "processing";
  const emptyDrafts = (papers ?? []).filter(isEmptyDraft);

  return (
    <div className="au-page">
      <PageHeader
        icon={<PageIcon size={24} />}
        title={page.label}
        description={page.description}
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => { setPdfError(""); setPdfOpen(true); }}><Sparkles size={16} /> PDF dan yuklash (AI)</button>
          <button type="button" className={primaryButton} onClick={() => setCreating(true)}><FilePlus2 size={16} /> Yangi varaq</button>
        </>}
      />
      <ErrorNote message={error} />
      {notice && <p className="au-notice" role="status">{notice}</p>}

      <div className="au-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!kind} className={!kind ? "is-on" : ""} onClick={() => setKind("")}>Hammasi</button>
        {KINDS.map((k) => <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}
      </div>

      {(total > 0 || filtering) && (
        <div className="au-toolbar">
          {(manyPapers || search) && <label className="au-search"><Search size={16} aria-hidden /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Varaq nomi bo‘yicha qidirish" aria-label="Qidirish" /></label>}
          {templates.length > 1 && (formatsPresent || formatChoice) && (
            <select className="au-select" value={formatChoice} onChange={(e) => setFormatChoice(e.target.value)} aria-label="Format bo‘yicha">
              <option value="">Barcha formatlar</option>
              {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          )}
          {manyPapers && (
            <select className="au-select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Saralash">
              <option value="updated">Yangilangan avval</option>
              <option value="title">Nomi bo‘yicha</option>
              <option value="questions">Savollar soni bo‘yicha</option>
            </select>
          )}
          <div className="au-chips" role="group" aria-label="Holat">
            {([["active", "Faol", counts.active], ["draft", "Qoralama", counts.draft], ["published", "Nashr qilingan", counts.published], ["archived", "Arxiv", counts.archived]] as const)
              .filter(([value, , count]) => value === "active" || count > 0 || statusFilter === value)
              .map(([value, label, count]) => (
                <button key={value} type="button" aria-pressed={statusFilter === value} className={statusFilter === value ? "is-on" : ""} onClick={() => setStatusFilter(value)}>{label} <i>{count}</i></button>
              ))}
          </div>
          {emptyDrafts.length > 0 && statusFilter !== "archived" && (
            <button type="button" className="au-link is-danger" onClick={() => void removeEmptyDrafts()}><Trash2 size={14} /> {emptyDrafts.length} ta bo‘sh qoralamani o‘chirish</button>
          )}
        </div>
      )}

      <div className="au-card is-flush">
        {!papers ? <p className="au-empty">Yuklanmoqda…</p> : shown.length === 0 ? (
          filtering
            ? <EmptyState icon={<Search size={34} />} title="Hech narsa topilmadi" text="Qidiruv yoki filtrni o‘zgartiring." />
            : <EmptyState icon={<PageIcon size={34} />} title="Imtihon varag‘i yo‘q" text="«Yangi varaq» ni bosing. Bo‘limlar shablondan tayyor bo‘ladi." />
        ) : (
          <ul className="au-papers">
            {shown.map((paper) => (
              <li key={paper.id}>
                <Link to={`${base}/exams/${page.slug}/${paper.id}`} className="au-paper-main">
                  <span className="au-paper-kind">{KIND_LABEL[paper.kind]}</span>
                  <b>{paper.title}{isEmptyDraft(paper) && paper.importStatus !== "failed" && <span className="au-flag">Bo‘sh</span>}</b>
                  <small>{showFormat && templateById(paper.format) ? `${templateById(paper.format)?.label} · ` : ""}{paper.durationMin ? `${paper.durationMin} daqiqa · ` : ""} {paper.sections} bo‘lim · {paper.questions} savol · {paper.points} ball · {new Date(paper.updatedAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small>
                  <span className="au-skills">{paper.skills.filter((s) => s !== "general").map((s) => <i key={s}>{SKILL_LABEL[s]}</i>)}</span>
                  {paper.importStatus === "processing" && <span className="au-import is-processing"><LoaderCircle size={14} className="au-spin" /> AI o‘qimoqda… {paper.importProgress}</span>}
                  {paper.importStatus === "failed" && <span className="au-import is-failed">PDF o‘qilmadi: {paper.importError}</span>}
                  {paper.importStatus === "done" && paper.importError && <span className="au-import is-failed">{paper.importError}</span>}
                  {paper.importStatus !== "processing" && (paper.reviewCount ?? 0) > 0 && <span className="au-import is-review"><FileText size={14} /> {paper.reviewCount} ta savol tekshirilishi kerak</span>}
                </Link>
                <em className={`au-status is-${paper.status}`}>{STATUS_LABEL[paper.status]}</em>
                <div className="au-row-actions">
                  {paper.status === "draft" && <button type="button" className={secondaryButton} disabled={paper.importStatus === "processing"} onClick={() => void act(() => setPaperStatus(paper.id, "published"), "Varaq nashr qilindi.")}>Nashr qilish</button>}
                  {paper.status === "published" && <button type="button" className={secondaryButton} onClick={() => void act(() => setPaperStatus(paper.id, "draft"), "Qoralamaga qaytarildi.")}>Qoralamaga</button>}
                  <button type="button" className="au-icon-btn" title="Nusxa olish va ochish" aria-label="Nusxa olish" onClick={() => void act(async () => { const copy = await duplicatePaper(paper.id); navigate(`${base}/exams/${page.slug}/${copy.id}`); }, "Nusxa yaratildi.")}><Copy size={16} /></button>
                  {paper.status === "archived"
                    ? <button type="button" className="au-icon-btn" title="Arxivdan qaytarish" aria-label="Arxivdan qaytarish" onClick={() => void act(() => setPaperStatus(paper.id, "draft"), "Arxivdan qoralamaga qaytarildi.")}><ArchiveRestore size={16} /></button>
                    : <button type="button" className="au-icon-btn" title="Arxivga olish" aria-label="Arxivga olish" onClick={() => void act(() => setPaperStatus(paper.id, "archived"), "Arxivga olindi.")}><Archive size={16} /></button>}
                  <button type="button" className="au-icon-btn is-danger" title="O‘chirish" aria-label="O‘chirish" onClick={() => { if (window.confirm(`“${paper.title}” varag‘ini o‘chirasizmi? Qaytarib bo‘lmaydi.`)) void act(() => deletePaper(paper.id), "Varaq o‘chirildi."); }}><Trash2 size={16} /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {pdfOpen && (
        <Dialog title={`PDF dan savollar yuklash: ${page.label}`} description="AI savollarni o‘qib qoralama varaq yaratadi. Savollar sariq belgilanadi: avval tekshirib «Tasdiqlash» ni bosasiz, shundan keyingina nashr qilinadi." onClose={() => { if (!pdfBusy) setPdfOpen(false); }} onSubmit={uploadPdf}>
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
                <select className={inputClass} value={pdfForm.templateId} onChange={(e) => setPdfForm({ ...pdfForm, ...withTemplate(e.target.value, pdfForm.durationMin) })}>
                  {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
          </div>
          {templateById(pdfForm.templateId)?.sections().some((sec) => sec.skill === "listening") && (
            <label>Listening audio (ixtiyoriy, {UPLOAD_LIMIT_MB.audio} MB gacha, bir nechta fayl mumkin)
              <input className={inputClass} type="file" multiple accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.wav" onChange={(e) => setPdfAudio(Array.from(e.target.files ?? []))} />
              <span className="au-hint">{pdfAudio.length === 0 ? "Audio shu yerda yuklansa, Listening bo‘limlariga o‘zi biriktiriladi. Keyin ham varaq ichida qo‘shish mumkin." : pdfAudio.length === 1 ? "Bitta audio hamma Listening bo‘limiga qo‘yiladi." : `${pdfAudio.length} ta audio tartib bo‘yicha: 1-fayl 1-bo‘limga, 2-fayl 2-bo‘limga…`}</span>
            </label>
          )}
          <p className="au-hint">Faqat matni bor PDF o‘qiladi. Rasm yoki skaner qilingan PDF hozircha o‘qilmaydi. To‘g‘ri javoblar PDF da bo‘lmasa, AI o‘zi hisoblaydi va savol «tekshirilsin» bo‘lib qoladi.</p>
          {pdfError && <p className="au-field-error" role="alert">{pdfError}</p>}
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setPdfOpen(false)} disabled={pdfBusy}>Bekor qilish</button><button type="submit" className={primaryButton} disabled={pdfBusy}>{pdfBusy ? "Yuklanmoqda…" : "Yuklash va o‘qish"}</button></div>
        </Dialog>
      )}

      {creating && (
        <Dialog title={`Yangi varaq: ${page.label}`} description={`Fan: ${page.subject}. Keyin bo‘limlar va savollarni tahrirlash oynasida qo‘shasiz.`} onClose={() => setCreating(false)} onSubmit={create}>
          <div className="au-form">
            <label>Imtihon turi
              <select className={inputClass} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PaperKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </label>
            <label>Nomi<input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Masalan: IELTS Mock 1" required minLength={2} autoFocus /></label>
            {showTemplateSelect && (
              <label>Shablon
                <select className={inputClass} value={form.templateId} onChange={(e) => setForm({ ...form, ...withTemplate(e.target.value, form.durationMin) })}>
                  {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
            {templateById(form.templateId) && <p className="au-hint">{templateById(form.templateId)?.hint}</p>}
            <label>Umumiy davomiylik, daqiqa (ixtiyoriy)<input className={inputClass} type="number" min={1} max={600} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} /></label>
          </div>
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setCreating(false)}>Bekor qilish</button><button type="submit" className={primaryButton} disabled={busy}>{busy ? "Yaratilmoqda…" : "Yaratish va tahrirlash"}</button></div>
        </Dialog>
      )}
    </div>
  );
}
