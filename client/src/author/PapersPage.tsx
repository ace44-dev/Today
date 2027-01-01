import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Archive, ArchiveRestore, Copy, FileDown, FilePlus2, FileText, FolderOpen, Headphones, KeyRound, LoaderCircle, Search, Sparkles, Trash2, X } from "lucide-react";
import { uploadFile, UPLOAD_LIMIT_MB } from "../services/siteApi";
import { createPaper, deletePaper, duplicatePaper, getPapers, importPaperPdfs, setPaperStatus, type PaperKind, type PaperSkill, type PaperStatus, type PaperSummary } from "../services/academicApi";
import { useAuthorScope } from "./authorScope";
import { SAMPLE_PDF_URL } from "../components/questionFormat";
import { Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { isEnglishSubject, KIND_LABEL, SKILL_LABEL, STATUS_LABEL } from "./authorUi";
import { PAPER_TEMPLATES, durationOf, templateById } from "./paperTemplates";
import { pageBySlug, usePaperPages, type PaperPage } from "./paperPages";
import { AUDIO_FILE, DOC_FILE, compareDocs, guessSkill, pairAudio, roleOf, type FileRole } from "./folderImport";
import { hasText } from "../lib/alphabetFold";

const KINDS = Object.keys(KIND_LABEL) as PaperKind[];
const SKILLS = Object.keys(SKILL_LABEL) as PaperSkill[];
const MAX_DOCS = 24;
const MAX_AUDIO = 12;
type PdfEntry = { file: File; skill: PaperSkill; role: FileRole };

const pathOf = (file: File) => (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;

/** Tanlangan shablonga mos davomiylik (fan sahifadan olinadi, tanlanmaydi). */
function withTemplate(templateId: string, durationMin: string, subject?: string) {
  const minutes = durationOf(templateById(templateId), subject);
  return { templateId, durationMin: minutes ? String(minutes) : durationMin };
}

/** `/exams/:slug`: har imtihon turi o'z sahifasiga ega. Noma'lum manzil birinchi sahifaga yo'naltiriladi. */
export default function PapersPage() {
  const { slug } = useParams();
  const { pages, ready } = usePaperPages();
  const page = pageBySlug(slug);
  const { base } = useAuthorScope();
  if (!ready) return <div className="au-page"><p className="au-empty">Yuklanmoqda…</p></div>;
  if (!page) return pages[0] ? <Navigate to={`${base}/exams/${pages[0].slug}`} replace /> : <Navigate to={`${base}/subjects`} replace />;
  return <PapersList key={slug} page={page} />;
}

function PapersList({ page }: { page: PaperPage }) {
  /** readOnly: HR savol tuzuvchi nashr qilgan varaqlarni faqat ko'radi va imtihonga qo'yadi. */
  const { base, audience, readOnly } = useAuthorScope();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = params.get("kind") ?? "";
  const staff = audience === "staff";
  const templates = PAPER_TEMPLATES.filter((item) => page.formats.includes(item.id) && !(staff && item.id === "entrance"));
  /** Xodim imtihonida til fanlari o‘z imtihon tuzilmasi, maktab va gumanitar fanlar milliy sertifikat tuzilmasi bilan ochiladi. */
  const firstTemplate = (staff ? (templates.find((item) => item.id === "cefr-ielts") ?? templates.find((item) => item.id === "national-certificate"))?.id : undefined) ?? templates[0]?.id ?? "";
  const [papers, setPapers] = useState<PaperSummary[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(!readOnly && params.get("new") === "1");
  const [form, setForm] = useState({ kind: (kind || "mock") as PaperKind, title: "", ...withTemplate(firstTemplate, "", page.subject) });
  const [busy, setBusy] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfFiles, setPdfFiles] = useState<PdfEntry[]>([]);
  const [pdfForm, setPdfForm] = useState({ kind: "mock" as PaperKind, title: "", ...withTemplate(firstTemplate, "", page.subject) });
  const [pdfAudio, setPdfAudio] = useState<File[]>([]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfError, setPdfError] = useState("");
  const formatFilter = page.formats.join(",");
  const english = isEnglishSubject(page.subject);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"active" | PaperStatus>("active");
  const [formatChoice, setFormatChoice] = useState("");
  const [sort, setSort] = useState<"updated" | "title" | "questions">("updated");

  async function load() {
    try { setPapers(await getPapers({ audience, kind: kind || undefined, format: formatChoice || formatFilter, subject: page.subject })); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Röyxatni yuklab bölmadi."); }
  }
  useEffect(() => { void load(); }, [kind, formatFilter, formatChoice]); // eslint-disable-line react-hooks/exhaustive-deps

  // PDF qayta ishlanayotgan varaqlar bo'lsa, holatni har 4 soniyada yangilab turamiz.
  const processing = papers?.some((paper) => paper.importStatus === "processing") ?? false;
  useEffect(() => {
    if (!processing) return;
    const timer = window.setInterval(() => { void load(); }, 4000);
    return () => window.clearInterval(timer);
  }, [processing, kind, formatFilter, formatChoice]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Tanlangan fayllarni savollar (PDF/Word/matn) va audioga ajratadi; bo'lim papka nomidan, javoblar kaliti fayl nomidan aniqlanadi. */
  function addFiles(list: FileList | null) {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    const docs: PdfEntry[] = files.filter((file) => DOC_FILE.test(file.name)).map((file) => ({ file, skill: english ? guessSkill(pathOf(file)) : "general", role: roleOf(file.name) }));
    const audio = files.filter((file) => AUDIO_FILE.test(file.name));
    setPdfFiles((current) => [...current, ...docs.filter((item) => !current.some((old) => old.file.name === item.file.name && old.file.size === item.file.size))].sort((x, y) => compareDocs({ skill: x.skill, path: pathOf(x.file) }, { skill: y.skill, path: pathOf(y.file) })).slice(0, MAX_DOCS));
    setPdfAudio((current) => [...current, ...audio.filter((item) => !current.some((old) => old.name === item.name && old.size === item.size))].sort((x, y) => pathOf(x).localeCompare(pathOf(y), "en", { numeric: true })).slice(0, MAX_AUDIO));
    const folder = files.map(pathOf).find((path) => path.includes("/"))?.split("/")[0];
    const first = docs.find((item) => item.role === "questions")?.file.name.replace(/\.[a-z0-9]+$/i, "");
    setPdfForm((form) => (form.title ? form : { ...form, title: folder ?? first ?? "" }));
    setPdfError("");
  }

  /** Har savollar fayliga mos audio (nomi bo'yicha); juftlanmagani serverda tartib bilan biriktiriladi. */
  const audioPairs = useMemo(
    () => pairAudio(pdfFiles.map((item) => ({ name: item.file.name, path: pathOf(item.file), skill: item.skill, role: item.role })), pdfAudio.map((file) => ({ name: file.name, path: pathOf(file) }))),
    [pdfFiles, pdfAudio],
  );

  async function uploadPdf(event: FormEvent) {
    event.preventDefault();
    if (!pdfFiles.some((item) => item.role === "questions")) { setPdfError("Kamida bitta savollar fayli (PDF, Word yoki matn) tanlang."); return; }
    const tooBig = pdfAudio.find((file) => file.size > UPLOAD_LIMIT_MB.audio * 1024 * 1024);
    if (tooBig) { setPdfError(`«${tooBig.name}» ${UPLOAD_LIMIT_MB.audio} MB dan katta.`); return; }
    setPdfBusy(true); setPdfError("");
    try {
      const uploaded: string[] = [];
      for (const file of pdfAudio) uploaded.push((await uploadFile("audio", file)).url);
      const audioMap = audioPairs.map((index) => (index === null ? null : uploaded[index]));
      const audioUrls = uploaded.filter((_, index) => !audioPairs.includes(index));
      const firstName = (pdfFiles.find((item) => item.role === "questions") ?? pdfFiles[0]).file.name.replace(/\.[a-z0-9]+$/i, "");
      const result = await importPaperPdfs(pdfFiles, { audioUrls, audioMap, title: pdfForm.title.trim() || firstName, subject: page.subject, kind: pdfForm.kind, format: pdfForm.templateId || undefined, audience });
      setPdfOpen(false); setPdfFiles([]); setPdfAudio([]); setPdfForm({ kind: "mock", title: "", ...withTemplate(firstTemplate, "", page.subject) });
      setNotice(`${result.files > 1 ? `${result.files} ta fayl` : "Fayl"} qabul qilindi (${result.pages} sahifa). AI savollarni öqimoqda, tugagaç varaq qoralama bölib çiqadi.`);
      await load();
    } catch (cause) { setPdfError(cause instanceof Error ? cause.message : "Fayllarni yuklab bölmadi."); }
    finally { setPdfBusy(false); }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const chosen = templateById(form.templateId);
      const paper = await createPaper({
        audience, kind: form.kind, format: chosen?.id ?? null, title: form.title, subject: page.subject,
        durationMin: form.durationMin ? Number(form.durationMin) : null, sections: chosen ? chosen.sections(page.subject) : [],
      });
      navigate(`${base}/exams/${page.slug}/${paper.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Yaratib bölmadi."); setBusy(false); }
  }

  async function act(run: () => Promise<unknown>, success: string) {
    setError(""); setNotice("");
    try { await run(); setNotice(success); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Amalni bajarib bölmadi."); }
  }

  async function removeEmptyDrafts() {
    if (emptyDrafts.length === 0) return;
    if (!window.confirm(`${emptyDrafts.length} ta böş qoralama varaq öçiriladi (savoli yöq). Davom etasizmi?`)) return;
    await act(async () => { for (const paper of emptyDrafts) await deletePaper(paper.id); }, `${emptyDrafts.length} ta böş varaq öçirildi.`);
  }

  const setKind = (value: string) => setParams(value ? { kind: value } : {});
  const showTemplateSelect = !staff && templates.length > 1;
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
      .filter((paper) => !needle || hasText(paper.title, needle))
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
      {!readOnly && <PageHeader
        icon={<PageIcon size={24} />}
        title={page.label}
        description={page.description}
        actions={<>
          <button type="button" className={secondaryButton} onClick={() => { setPdfError(""); setPdfOpen(true); }}><Sparkles size={16} /> Fayl yoki papkadan yuklaş (AI)</button>
          <button type="button" className={primaryButton} onClick={() => setCreating(true)}><FilePlus2 size={16} /> Yangi varaq</button>
        </>}
      />}
      <ErrorNote message={error} />
      {notice && <p className="au-notice" role="status">{notice}</p>}

      {!staff && (
        <div className="au-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!kind} className={!kind ? "is-on" : ""} onClick={() => setKind("")}>Hammasi</button>
          {KINDS.map((k) => <button key={k} type="button" role="tab" aria-selected={kind === k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>)}
        </div>
      )}

      {(total > 0 || filtering) && (!readOnly || manyPapers || !!search) && (
        <div className="au-toolbar">
          {(manyPapers || search) && <label className="au-search"><Search size={16} aria-hidden /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Varaq nomi böyiça qidiriş" aria-label="Qidiriş" /></label>}
          {!staff && templates.length > 1 && (formatsPresent || formatChoice) && (
            <select className="au-select" value={formatChoice} onChange={(e) => setFormatChoice(e.target.value)} aria-label="Format böyiça">
              <option value="">Barça formatlar</option>
              {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          )}
          {manyPapers && (
            <select className="au-select" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Saralaş">
              <option value="updated">Yangilangan avval</option>
              <option value="title">Nomi böyiça</option>
              <option value="questions">Savollar soni böyiça</option>
            </select>
          )}
          {!readOnly && <div className="au-chips" role="group" aria-label="Holat">
            {([["active", "Faol", counts.active], ["draft", "Qoralama", counts.draft], ["published", "Naşr qilingan", counts.published], ["archived", "Arxiv", counts.archived]] as const)
              .filter(([value, , count]) => value === "active" || count > 0 || statusFilter === value)
              .map(([value, label, count]) => (
                <button key={value} type="button" aria-pressed={statusFilter === value} className={statusFilter === value ? "is-on" : ""} onClick={() => setStatusFilter(value)}>{label} <i>{count}</i></button>
              ))}
          </div>}
          {!readOnly && emptyDrafts.length > 0 && statusFilter !== "archived" && (
            <button type="button" className="au-link is-danger" onClick={() => void removeEmptyDrafts()}><Trash2 size={14} /> {emptyDrafts.length} ta böş qoralamani öçiriş</button>
          )}
        </div>
      )}

      <div className="au-card is-flush">
        {!papers ? <p className="au-empty">Yuklanmoqda…</p> : shown.length === 0 ? (
          filtering
            ? <EmptyState icon={<Search size={34} />} title="Heç narsa topilmadi" text="Qidiruv yoki filtrni özgartiring." />
            : readOnly
              ? <EmptyState icon={<PageIcon size={34} />} title="Naşr qilingan varaq yöq" text="Savol tuzuvchi bu fandan varaq naşr qilgaç, u şu yerda çiqadi." />
              : <EmptyState icon={<PageIcon size={34} />} title="Imtihon varaği yöq" text="«Yangi varaq» ni bosing. Bölimlar şablondan tayyor böladi." />
        ) : (
          <ul className="au-papers">
            {shown.map((paper) => (
              <li key={paper.id}>
                <PaperMain readOnly={!!readOnly} to={`${base}/exams/${page.slug}/${paper.id}`}>
                  <span className="au-paper-kind">{KIND_LABEL[paper.kind]}</span>
                  <b>{paper.title}{isEmptyDraft(paper) && paper.importStatus !== "failed" && <span className="au-flag">Böş</span>}</b>
                  <small>{showFormat && templateById(paper.format) ? `${templateById(paper.format)?.label} · ` : ""}{paper.durationMin ? `${paper.durationMin} daqiqa · ` : ""} {paper.sections} bölim · {paper.questions} savol · {paper.points} ball · {new Date(paper.updatedAt).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small>
                  <span className="au-skills">{paper.skills.filter((s) => s !== "general").map((s) => <i key={s}>{SKILL_LABEL[s]}</i>)}</span>
                  {paper.importStatus === "processing" && <span className="au-import is-processing"><LoaderCircle size={14} className="au-spin" /> AI öqimoqda… {paper.importProgress}</span>}
                  {paper.importStatus === "failed" && <span className="au-import is-failed">PDF öqilmadi: {paper.importError}</span>}
                  {paper.importStatus === "done" && paper.importError && <span className="au-import is-failed">{paper.importError}</span>}
                  {paper.importStatus !== "processing" && (paper.reviewCount ?? 0) > 0 && <span className="au-import is-review"><FileText size={14} /> {paper.reviewCount} ta savol tekşirilişi kerak</span>}
                </PaperMain>
                {readOnly ? (
                  <div className="au-row-actions">
                    <button type="button" className={primaryButton} onClick={() => navigate(`${base}/exams?view=start&subject=${encodeURIComponent(paper.subject)}`)}>Imtihon boşlaş</button>
                  </div>
                ) : <>
                <em className={`au-status is-${paper.status}`}>{STATUS_LABEL[paper.status]}</em>
                <div className="au-row-actions">
                  {paper.status === "draft" && <button type="button" className={secondaryButton} disabled={paper.importStatus === "processing"} onClick={() => void act(() => setPaperStatus(paper.id, "published"), "Varaq naşr qilindi.")}>Naşr qiliş</button>}
                  {paper.status === "published" && <button type="button" className={secondaryButton} onClick={() => void act(() => setPaperStatus(paper.id, "draft"), "Qoralamaga qaytarildi.")}>Qoralamaga</button>}
                  <button type="button" className="au-icon-btn" title="Nusxa oliş va oçiş" aria-label="Nusxa oliş" onClick={() => void act(async () => { const copy = await duplicatePaper(paper.id); navigate(`${base}/exams/${page.slug}/${copy.id}`); }, "Nusxa yaratildi.")}><Copy size={16} /></button>
                  {paper.status === "archived"
                    ? <button type="button" className="au-icon-btn" title="Arxivdan qaytariş" aria-label="Arxivdan qaytariş" onClick={() => void act(() => setPaperStatus(paper.id, "draft"), "Arxivdan qoralamaga qaytarildi.")}><ArchiveRestore size={16} /></button>
                    : <button type="button" className="au-icon-btn" title="Arxivga oliş" aria-label="Arxivga oliş" onClick={() => void act(() => setPaperStatus(paper.id, "archived"), "Arxivga olindi.")}><Archive size={16} /></button>}
                  <button type="button" className="au-icon-btn is-danger" title="Öçiriş" aria-label="Öçiriş" onClick={() => { if (window.confirm(`“${paper.title}” varağini öçirasizmi? Qaytarib bölmaydi.`)) void act(() => deletePaper(paper.id), "Varaq öçirildi."); }}><Trash2 size={16} /></button>
                </div>
                </>}
              </li>
            ))}
          </ul>
        )}
      </div>

      {pdfOpen && (
        <Dialog title={`Fayldan savollar yuklash: ${page.label}`} description="Butun papkani tanlang: AI har faylni öz bölimiga qöyadi, audio va javoblarni ulaydi, qoralama varaq yaratadi. Savollar sariq belgilanadi: avval tekşirib «Tasdiqlaş» ni bosasiz, şundan keyingina naşr qilinadi." onClose={() => { if (!pdfBusy) setPdfOpen(false); }} onSubmit={uploadPdf}>
          <div className="au-form">
            <div className="au-files">
              <div className="au-files-pick">
                <label className={`${secondaryButton} au-files-btn`}>
                  <FilePlus2 size={16} /> Fayllar tanlash
                  <input className="hidden" type="file" multiple accept="application/pdf,.pdf,.docx,.txt,audio/mpeg,audio/mp4,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.wav" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                </label>
                <label className={`${secondaryButton} au-files-btn`}>
                  <FolderOpen size={16} /> Papka tanlash
                  <input className="hidden" type="file" multiple {...{ webkitdirectory: "" }} onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
                </label>
              </div>
              <span className="au-hint">Papka tanlang (masalan «1-varaq»): ichidagi papka nomlari bölim bölib oladi (Listening, Reading, Writing, Speaking). PDF, Word (.docx) va matn (.txt), {MAX_DOCS} tagaça fayl, hammasi birgalikda 150 sahifagaça. Nomida «javob» yoki «answers» bölgan fayl javoblar kaliti hisoblanadi.</span>
              <a className="au-sample-link" href={SAMPLE_PDF_URL} download><FileDown size={15} /> Savol va javobni yozish namunasi (PDF)</a>
              {(pdfFiles.length > 0 || pdfAudio.length > 0) && (
                <ul className="au-file-list">
                  {pdfFiles.map((item, index) => (
                    <li key={`${item.file.name}-${index}`}>
                      {item.role === "key" ? <KeyRound size={15} /> : <FileText size={15} />}<span title={pathOf(item.file)}>{item.file.name}</span>
                      {audioPairs[index] !== null && <em title="Shu fayl bölimiga ulanadi"><Headphones size={12} /> {pdfAudio[audioPairs[index] as number]?.name}</em>}
                      <button type="button" className="au-role-btn" aria-pressed={item.role === "key"} title="Javoblar kaliti: savollar emas, faqat töğri javoblar" onClick={() => setPdfFiles((list) => list.map((entry, i) => (i === index ? { ...entry, role: entry.role === "key" ? "questions" : "key" } : entry)))}>{item.role === "key" ? "Javoblar kaliti" : "Savollar"}</button>
                      {english && (
                        <select aria-label={`${item.file.name} bölimi`} value={item.skill} onChange={(e) => setPdfFiles((list) => list.map((entry, i) => (i === index ? { ...entry, skill: e.target.value as PaperSkill } : entry)))}>
                          {SKILLS.map((skill) => <option key={skill} value={skill}>{SKILL_LABEL[skill]}</option>)}
                        </select>
                      )}
                      <button type="button" aria-label="Olib tashlaş" onClick={() => setPdfFiles((list) => list.filter((_, i) => i !== index))}><X size={14} /></button>
                    </li>
                  ))}
                  {pdfAudio.map((file, index) => (
                    <li key={`${file.name}-${index}`}>
                      <Headphones size={15} /><span title={pathOf(file)}>{file.name}</span><em>{audioPairs.includes(index) ? "faylga ulandi" : "audio"}</em>
                      <button type="button" aria-label="Olib tashlaş" onClick={() => setPdfAudio((list) => list.filter((_, i) => i !== index))}><X size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
              {pdfAudio.length > 0 && <span className="au-hint">Audio nomi savollar fayli bilan bir xil bölsa (part1.docx ↔ part1.mp3) shu bölimga ulanadi. Ulanmagan audio: bittasi bölsa hamma Listening bölimiga, bir nechta bölsa tartib bilan qöyiladi.</span>}
            </div>
            {!staff && (
            <label>Imtihon turi
              <select className={inputClass} value={pdfForm.kind} onChange={(e) => setPdfForm({ ...pdfForm, kind: e.target.value as PaperKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </label>
            )}
            <label>Nomi<input className={inputClass} value={pdfForm.title} onChange={(e) => setPdfForm({ ...pdfForm, title: e.target.value })} placeholder="Masalan: Matematika Mock 1" /></label>
            {showTemplateSelect && (
              <label>Şablon
                <select className={inputClass} value={pdfForm.templateId} onChange={(e) => setPdfForm({ ...pdfForm, ...withTemplate(e.target.value, pdfForm.durationMin, page.subject) })}>
                  {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
          </div>
          <p className="au-hint">Faqat matni bor fayllar öqiladi: rasm yoki skaner qilingan PDF hozirça öqilmaydi. Töğri javoblar savollar yoki javoblar kalitida bölmasa, savol «tekşirilsin» bölib qoladi.</p>
          {pdfError && <p className="au-field-error" role="alert">{pdfError}</p>}
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setPdfOpen(false)} disabled={pdfBusy}>Bekor qiliş</button><button type="submit" className={primaryButton} disabled={pdfBusy}>{pdfBusy ? "Yuklanmoqda…" : "Yuklaş va öqiş"}</button></div>
        </Dialog>
      )}

      {creating && (
        <Dialog title={`Yangi varaq: ${page.label}`} description={`Fan: ${page.subject}. Keyin bo‘limlar va savollarni tahrirlash oynasida qo‘shasiz.`} onClose={() => setCreating(false)} onSubmit={create}>
          <div className="au-form">
            {!staff && (
            <label>Imtihon turi
              <select className={inputClass} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as PaperKind })}>{KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            </label>
            )}
            <label>Nomi<input className={inputClass} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Masalan: IELTS Mock 1" required minLength={2} autoFocus /></label>
            {showTemplateSelect && (
              <label>Şablon
                <select className={inputClass} value={form.templateId} onChange={(e) => setForm({ ...form, ...withTemplate(e.target.value, form.durationMin, page.subject) })}>
                  {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>
              </label>
            )}
            {templateById(form.templateId) && <p className="au-hint">{templateById(form.templateId)?.hint}</p>}
            <label>Umumiy davomiylik, daqiqa (ixtiyoriy)<input className={inputClass} type="number" min={1} max={600} value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} /></label>
          </div>
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setCreating(false)}>Bekor qiliş</button><button type="submit" className={primaryButton} disabled={busy}>{busy ? "Yaratilmoqda…" : "Yaratiş va tahrirlaş"}</button></div>
        </Dialog>
      )}
    </div>
  );
}

/** Varaq qatori: muallif uchun muharrirga havola, HR uchun oddiy ko'rinish (tahrirlab bo'lmaydi). */
function PaperMain({ readOnly, to, children }: { readOnly: boolean; to: string; children: ReactNode }) {
  return readOnly ? <div className="au-paper-main">{children}</div> : <Link to={to} className="au-paper-main">{children}</Link>;
}
