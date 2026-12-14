import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronUp, CircleCheck, ClipboardPaste, FileAudio, LoaderCircle, Plus, Save, Send, TriangleAlert, Trash2, Wand2 } from "lucide-react";
import { getPaper, savePaper, setPaperStatus, type Paper, type PaperKind, type PaperQuestion, type PaperQuestionKind, type PaperSection, type PaperSkill } from "../services/academicApi";
import { assetUrl, uploadFile, UPLOAD_LIMIT_MB } from "../services/siteApi";
import { isModuleSubdomain } from "../services/subdomains";
import { Dialog, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { KIND_LABEL, SKILL_HINT, SKILL_LABEL, STATUS_LABEL, isEnglishSubject, newQuestion, newSection, parseQuestions } from "./authorUi";
import { EXAM_SUBJECTS, PAPER_TEMPLATES, templateById } from "./paperTemplates";
import { pageByFormat } from "./paperPages";

const SKILLS = Object.keys(SKILL_LABEL) as PaperSkill[];
const kindsFor = (skill: PaperSkill): PaperQuestionKind[] => (skill === "writing" || skill === "speaking" ? ["open"] : skill === "general" ? ["mcq", "short", "open"] : ["mcq", "short"]);
const KIND_NAME: Record<PaperQuestionKind, string> = { mcq: "Variantli", short: "Qisqa javob", open: "Ochiq topshiriq" };

function AudioField({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(file: File | undefined) {
    if (!file) return;
    if (file.size > UPLOAD_LIMIT_MB.audio * 1024 * 1024) { setError(`Fayl ${UPLOAD_LIMIT_MB.audio} MB dan oshmasligi kerak.`); return; }
    setBusy(true); setError("");
    try { onChange((await uploadFile("audio", file)).url); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Audio yuklanmadi."); }
    finally { setBusy(false); }
  }
  return (
    <div className="au-audio">
      <span className="au-label">Audio fayl (MP3, M4A, OGG, WAV — {UPLOAD_LIMIT_MB.audio} MB gacha)</span>
      {value && <audio controls src={assetUrl(value)} preload="metadata" />}
      <div className="au-audio-row">
        <label className={secondaryButton}>
          {busy ? <LoaderCircle size={16} className="au-spin" /> : <FileAudio size={16} />}
          {value ? "Almashtirish" : "Audio yuklash"}
          <input type="file" accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.wav" hidden disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {value && <button type="button" className="au-icon-btn is-danger" title="Audioni olib tashlash" aria-label="Audioni olib tashlash" onClick={() => onChange(null)}><Trash2 size={16} /></button>}
      </div>
      {error && <p className="au-field-error" role="alert">{error}</p>}
    </div>
  );
}

function QuestionEditor({ index, question, skill, onChange, onRemove, onMove }: { index: number; question: PaperQuestion; skill: PaperSkill; onChange: (q: PaperQuestion) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void }) {
  const kinds = kindsFor(skill);
  const group = useId();
  const set = (patch: Partial<PaperQuestion>) => onChange({ ...question, ...patch });
  function setKind(kind: PaperQuestionKind) {
    onChange({ ...newQuestion(kind), prompt: question.prompt, points: kind === "open" ? 9 : question.points, needsReview: question.needsReview, sourcePage: question.sourcePage, confidence: question.confidence });
  }
  const options = question.options ?? [];
  return (
    <div className={`au-q${question.needsReview ? " is-review" : ""}`}>
      {question.needsReview && (
        <div className="au-review">
          <TriangleAlert size={16} />
          <span>AI tekshirishni so‘raydi{question.sourcePage ? ` · PDF ${question.sourcePage}-sahifa` : ""}{typeof question.confidence === "number" ? ` · ishonch ${Math.round(question.confidence * 100)}%` : ""}. Savol va to‘g‘ri javobni PDF bilan solishtiring.</span>
          <button type="button" className="au-review-ok" onClick={() => set({ needsReview: false })}><CircleCheck size={15} /> Tasdiqlash</button>
        </div>
      )}
      <div className="au-q-head">
        <span className="au-q-num">{index + 1}</span>
        {kinds.length > 1 ? (
          <select className="au-select" value={question.kind} onChange={(e) => setKind(e.target.value as PaperQuestionKind)} aria-label="Savol turi">{kinds.map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select>
        ) : <span className="au-chip">{KIND_NAME[question.kind]}</span>}
        <label className="au-points">Ball<input type="number" min={1} max={100} value={question.points} onChange={(e) => set({ points: Number(e.target.value) })} /></label>
        <div className="au-q-tools">
          <button type="button" className="au-icon-btn" aria-label="Yuqoriga" onClick={() => onMove(-1)}><ChevronUp size={16} /></button>
          <button type="button" className="au-icon-btn" aria-label="Pastga" onClick={() => onMove(1)}><ChevronDown size={16} /></button>
          <button type="button" className="au-icon-btn is-danger" aria-label="Savolni o‘chirish" onClick={onRemove}><Trash2 size={16} /></button>
        </div>
      </div>
      <textarea className={`${inputClass} au-textarea`} rows={question.kind === "open" ? 3 : 2} value={question.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder={question.kind === "open" ? "Topshiriq matni (masalan: Describe the chart…)" : "Savol matni"} aria-label="Savol matni" />
      {question.kind === "mcq" && (
        <div className="au-options">
          {options.map((option, i) => (
            <div key={i} className={`au-option${question.correctIndex === i ? " is-correct" : ""}`}>
              <input type="radio" name={`correct-${group}`} checked={question.correctIndex === i} onChange={() => set({ correctIndex: i })} aria-label={`${String.fromCharCode(65 + i)} to‘g‘ri javob`} title="To‘g‘ri javob" />
              <span>{String.fromCharCode(65 + i)}</span>
              <input className={inputClass} value={option} onChange={(e) => set({ options: options.map((o, j) => (j === i ? e.target.value : o)) })} placeholder={`${String.fromCharCode(65 + i)} variant`} aria-label={`${String.fromCharCode(65 + i)} variant`} />
              {options.length > 2 && <button type="button" className="au-icon-btn" aria-label="Variantni olib tashlash" onClick={() => set({ options: options.filter((_, j) => j !== i), correctIndex: question.correctIndex === null ? 0 : Math.max(0, question.correctIndex - (i <= question.correctIndex ? 1 : 0)) })}><Trash2 size={14} /></button>}
            </div>
          ))}
          {options.length < 6 && <button type="button" className="au-add-option" onClick={() => set({ options: [...options, ""] })}><Plus size={14} /> Variant qo‘shish</button>}
        </div>
      )}
      {question.kind === "short" && <input className={inputClass} value={question.answer ?? ""} onChange={(e) => set({ answer: e.target.value })} placeholder="To‘g‘ri javob (aniq matn)" aria-label="To‘g‘ri javob" />}
      {question.kind === "open" && <p className="au-hint">Examiner bu topshiriqni qo‘lda baholaydi (maksimal ball: {question.points}).</p>}
    </div>
  );
}

function SectionEditor({ section, index, total, onChange, onRemove, onMove }: { section: PaperSection; index: number; total: number; onChange: (s: PaperSection) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void }) {
  const [open, setOpen] = useState(true);
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const parsed = pasteText.trim() ? parseQuestions(pasteText) : null;
  const set = (patch: Partial<PaperSection>) => onChange({ ...section, ...patch });
  const setQuestions = (questions: PaperQuestion[]) => set({ questions });
  const moveQuestion = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= section.questions.length) return;
    const next = [...section.questions];
    [next[i], next[j]] = [next[j], next[i]];
    setQuestions(next);
  };
  const auto = section.skill !== "writing" && section.skill !== "speaking";
  const points = section.questions.reduce((sum, q) => sum + q.points, 0);
  const canPaste = auto;

  return (
    <section className={`au-section is-${section.skill}`}>
      <header className="au-section-head">
        <button type="button" className="au-collapse" aria-expanded={open} aria-label={open ? "Yig‘ish" : "Ochish"} onClick={() => setOpen(!open)}>{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</button>
        <span className={`au-skill is-${section.skill}`}>{SKILL_LABEL[section.skill]}</span>
        <input className="au-title-input" value={section.title} onChange={(e) => set({ title: e.target.value })} placeholder="Bo‘lim nomi" aria-label="Bo‘lim nomi" />
        <span className="au-section-meta">{section.questions.length} savol · {points} ball</span>
        <div className="au-q-tools">
          <button type="button" className="au-icon-btn" aria-label="Bo‘limni yuqoriga" disabled={index === 0} onClick={() => onMove(-1)}><ChevronUp size={16} /></button>
          <button type="button" className="au-icon-btn" aria-label="Bo‘limni pastga" disabled={index === total - 1} onClick={() => onMove(1)}><ChevronDown size={16} /></button>
          <button type="button" className="au-icon-btn is-danger" aria-label="Bo‘limni o‘chirish" onClick={() => { if (section.questions.length === 0 || window.confirm(`“${section.title || SKILL_LABEL[section.skill]}” bo‘limi va ${section.questions.length} ta savolni o‘chirasizmi?`)) onRemove(); }}><Trash2 size={16} /></button>
        </div>
      </header>

      {open && (
        <div className="au-section-body">
          <p className="au-hint">{SKILL_HINT[section.skill]}</p>
          <div className="au-grid-2">
            <label>Davomiylik, daqiqa<input className={inputClass} type="number" min={1} max={600} value={section.durationMin ?? ""} onChange={(e) => set({ durationMin: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Ko‘rsatma (o‘quvchiga)<input className={inputClass} value={section.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="Masalan: Barcha savollarga javob bering" /></label>
          </div>
          {section.skill === "listening" && <AudioField value={section.audioUrl} onChange={(audioUrl) => set({ audioUrl })} />}
          {(section.skill === "reading" || section.skill === "listening") && (
            <label>{section.skill === "reading" ? "Matn (passage)" : "Transkript (ixtiyoriy, o‘quvchiga ko‘rsatilmaydi)"}
              <textarea className={`${inputClass} au-textarea`} rows={section.skill === "reading" ? 8 : 3} value={section.passage} onChange={(e) => set({ passage: e.target.value })} />
            </label>
          )}

          <div className="au-questions">
            {section.questions.map((q, i) => (
              <QuestionEditor key={i} index={i} question={q} skill={section.skill}
                onChange={(next) => setQuestions(section.questions.map((x, j) => (j === i ? next : x)))}
                onRemove={() => setQuestions(section.questions.filter((_, j) => j !== i))}
                onMove={(dir) => moveQuestion(i, dir)} />
            ))}
            {section.questions.length === 0 && <p className="au-empty">Bu bo‘limda hali savol yo‘q.</p>}
          </div>
          <div className="au-add-row">
            <button type="button" className={secondaryButton} onClick={() => setQuestions([...section.questions, newQuestion(auto ? "mcq" : "open")])}><Plus size={16} /> {auto ? "Savol qo‘shish" : "Topshiriq qo‘shish"}</button>
            {canPaste && <button type="button" className={secondaryButton} onClick={() => { setPasteText(""); setPasting(true); }}><ClipboardPaste size={16} /> Matndan qo‘shish</button>}
          </div>
        </div>
      )}

      {pasting && (
        <Dialog wide title="Matndan savol qo‘shish" description="Savollarni bo‘sh qator bilan ajrating. Har birida variantlar (A, B, C…) va «Javob: B» qatori bo‘lsin."
          onClose={() => setPasting(false)}
          onSubmit={(event) => { event.preventDefault(); if (parsed?.questions.length) { setQuestions([...section.questions.filter((q) => q.prompt.trim() || q.options?.some((o) => o.trim())), ...parsed.questions]); setPasting(false); } }}>
          <textarea className={`${inputClass} au-textarea au-mono`} rows={12} value={pasteText} onChange={(e) => setPasteText(e.target.value)} autoFocus
            placeholder={"1. Where does Anna live?\nA) London\nB) Paris\nC) Rome\nJavob: A\n\n2. How old is she?\nA) Nine\nB) Ten\nC) Eleven\nJavob: B"} />
          <p className={`au-hint${parsed && parsed.questions.length === 0 ? " is-bad" : ""}`}>
            {!parsed ? "Savollarni shu yerga joylang (Word yoki Telegramdan nusxa)." : `${parsed.questions.length} ta savol tanildi${parsed.skipped ? `, ${parsed.skipped} ta blok o‘qilmadi (variant yoki «Javob:» qatori yo‘q)` : ""}.`}
          </p>
          <div className="au-dialog-actions"><button type="button" className={secondaryButton} onClick={() => setPasting(false)}>Bekor qilish</button><button type="submit" className={primaryButton} disabled={!parsed?.questions.length}>{parsed?.questions.length ?? 0} ta savolni qo‘shish</button></div>
        </Dialog>
      )}
    </section>
  );
}

function TemplatePicker({ onPick }: { onPick: (id: string) => void }) {
  const [value, setValue] = useState("");
  const chosen = templateById(value);
  return (
    <div className="au-template-picker">
      <select className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} aria-label="Shablon">
        <option value="">Shablon tanlang…</option>
        {PAPER_TEMPLATES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <button type="button" className={primaryButton} disabled={!chosen} onClick={() => onPick(value)}><Wand2 size={16} /> Qo‘llash</button>
      {chosen && <p className="au-hint">{chosen.hint}</p>}
    </div>
  );
}

export default function PaperEditorPage() {
  const { id } = useParams();
  const base = isModuleSubdomain("author") ? "" : "/author";
  const [paper, setPaper] = useState<Paper | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const draft = useRef<Paper | null>(null);
  const importing = paper?.importStatus === "processing";
  const [moreSkills, setMoreSkills] = useState(false);

  useEffect(() => {
    getPaper(Number(id)).then((p) => { setPaper(p); draft.current = p; }).catch((cause) => setError(cause instanceof Error ? cause.message : "Varaqni yuklab bo‘lmadi."));
  }, [id]);

  // PDF AI tomonidan qayta ishlanayotgan bo'lsa, tugaguncha holatni so'rab turamiz.
  useEffect(() => {
    if (!importing) return;
    const timer = window.setInterval(() => {
      getPaper(Number(id)).then((p) => { if (p.importStatus !== "processing") { setPaper(p); draft.current = p; } else setPaper((cur) => (cur ? { ...cur, importProgress: p.importProgress } : cur)); }).catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [importing, id]);

  const update = (patch: Partial<Paper>) => setPaper((current) => { if (!current) return current; const next = { ...current, ...patch }; draft.current = next; return next; });
  const touch = (patch: Partial<Paper>) => { update(patch); setDirty(true); setNotice(""); };
  const setSections = (sections: PaperSection[]) => touch({ sections });

  const save = useCallback(async (): Promise<Paper | null> => {
    const current = draft.current;
    if (!current) return null;
    setSaving(true); setError("");
    try {
      const saved = await savePaper(current.id, { kind: current.kind, format: current.format ?? null, title: current.title, subject: current.subject, description: current.description, durationMin: current.durationMin, sections: current.sections });
      draft.current = saved; setPaper(saved); setDirty(false); setNotice("Saqlandi.");
      return saved;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
      return null;
    } finally { setSaving(false); }
  }, []);

  async function publish() {
    const saved = dirty ? await save() : draft.current;
    if (!saved) return;
    setSaving(true); setError("");
    try {
      const next = await setPaperStatus(saved.id, saved.status === "published" ? "draft" : "published");
      draft.current = next; setPaper(next); setNotice(next.status === "published" ? "Nashr qilindi." : "Qoralamaga qaytarildi.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Holatni o‘zgartirib bo‘lmadi."); }
    finally { setSaving(false); }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") { event.preventDefault(); void save(); } };
    const onLeave = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = ""; } };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onLeave);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onLeave); };
  }, [save, dirty]);

  if (!paper) return <div className="au-page">{error ? <ErrorNote message={error} /> : <p className="au-empty">Yuklanmoqda…</p>}<Link to={`${base}/papers`} className="au-link"><ArrowLeft size={16} /> Ro‘yxatga qaytish</Link></div>;

  const backPage = pageByFormat(paper.format);
  const addSection = (skill: PaperSkill) => setSections([...paper.sections, newSection(skill)]);
  const applyTemplate = (id: string) => {
    const chosen = templateById(id);
    if (!chosen) return;
    touch({ sections: chosen.sections(), format: chosen.id, ...(chosen.subjects.length === 1 ? { subject: chosen.subjects[0] } : {}), ...(chosen.durationMin && !paper.durationMin ? { durationMin: chosen.durationMin } : {}) });
  };
  const moveSection = (i: number, dir: -1 | 1) => { const j = i + dir; if (j < 0 || j >= paper.sections.length) return; const next = [...paper.sections]; [next[i], next[j]] = [next[j], next[i]]; setSections(next); };
  const totalQuestions = paper.sections.reduce((n, s) => n + s.questions.length, 0);
  const totalPoints = paper.sections.reduce((n, s) => n + s.questions.reduce((m, q) => m + q.points, 0), 0);
  const english = isEnglishSubject(paper.subject) || paper.sections.some((s) => s.skill !== "general");
  const reviewCount = paper.sections.reduce((n, s) => n + s.questions.filter((q) => q.needsReview).length, 0);

  return (
    <div className="au-page">
      <div className="au-editor-bar">
        <Link to={backPage ? `${base}/exams/${backPage.slug}` : `${base}/papers`} className="au-back"><ArrowLeft size={16} /> {backPage?.label ?? "Varaqlar"}</Link>
        <span className={`au-status is-${paper.status}`}>{STATUS_LABEL[paper.status]}</span>
        <span className="au-dirty" aria-live="polite">{saving ? "Saqlanmoqda…" : dirty ? "Saqlanmagan o‘zgarishlar" : notice}</span>
        <div className="au-bar-actions">
          <button type="button" className={secondaryButton} onClick={() => void save()} disabled={saving || !dirty || importing}><Save size={16} /> Saqlash</button>
          <button type="button" className={primaryButton} onClick={() => void publish()} disabled={saving || importing}><Send size={16} /> {paper.status === "published" ? "Qoralamaga qaytarish" : "Nashr qilish"}</button>
        </div>
      </div>
      <ErrorNote message={error} />
      {importing && <p className="au-import-banner is-processing" role="status"><LoaderCircle size={16} className="au-spin" /> PDF ni AI o‘qimoqda… {paper.importProgress} Tugagach savollar shu yerda paydo bo‘ladi (tahrirlash vaqtincha yopiq).</p>}
      {paper.importStatus === "failed" && <p className="au-import-banner is-failed" role="alert"><TriangleAlert size={16} /> {paper.importError ?? "PDF o‘qilmadi."}</p>}
      {paper.importStatus === "done" && paper.importError && <p className="au-import-banner is-failed" role="status"><TriangleAlert size={16} /> {paper.importError}</p>}
      {!importing && reviewCount > 0 && <p className="au-import-banner is-review" role="status"><TriangleAlert size={16} /> {reviewCount} ta savol AI tomonidan yuklangan va tekshirilmagan (sariq). Hammasini tasdiqlamaguncha nashr qilib bo‘lmaydi.</p>}

      <section className="au-card">
        <div className="au-grid-meta">
          <label className="is-wide">Imtihon nomi<input className={inputClass} value={paper.title} onChange={(e) => touch({ title: e.target.value })} /></label>
          <label>Turi<select className={inputClass} value={paper.kind} onChange={(e) => touch({ kind: e.target.value as PaperKind })}>{(Object.keys(KIND_LABEL) as PaperKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
          <label>Fan<select className={inputClass} value={paper.subject} onChange={(e) => touch({ subject: e.target.value })}>{!(EXAM_SUBJECTS as readonly string[]).includes(paper.subject) && <option value={paper.subject}>{paper.subject} (ro‘yxatda yo‘q)</option>}{EXAM_SUBJECTS.map((subject) => <option key={subject} value={subject}>{subject}</option>)}</select></label>
          <label>Umumiy davomiylik, daqiqa<input className={inputClass} type="number" min={1} max={600} value={paper.durationMin ?? ""} onChange={(e) => touch({ durationMin: e.target.value ? Number(e.target.value) : null })} /></label>
          <label className="is-wide">Tavsif (ixtiyoriy)<input className={inputClass} value={paper.description} onChange={(e) => touch({ description: e.target.value })} placeholder="Kimlar uchun, qanday o‘tkaziladi" /></label>
        </div>
        <p className="au-summary">{paper.sections.length} bo‘lim · {totalQuestions} savol · {totalPoints} ball</p>
      </section>

      {paper.sections.map((section, i) => (
        <SectionEditor key={i} section={section} index={i} total={paper.sections.length}
          onChange={(next) => setSections(paper.sections.map((s, j) => (j === i ? next : s)))}
          onRemove={() => setSections(paper.sections.filter((_, j) => j !== i))}
          onMove={(dir) => moveSection(i, dir)} />
      ))}

      <section className="au-card au-add-sections">
        {english || moreSkills ? (
          <>
            <div><h3>Bo‘lim qo‘shish</h3><p>Ingliz tili imtihoni: Listening, Reading, Writing, Speaking. Boshqa fanlar uchun «Umumiy».</p></div>
            <div className="au-skill-buttons">
              {SKILLS.map((skill) => <button key={skill} type="button" className={secondaryButton} onClick={() => addSection(skill)}><Plus size={16} /> {SKILL_LABEL[skill]}</button>)}
              {paper.sections.length === 0 && <TemplatePicker onPick={applyTemplate} />}
            </div>
          </>
        ) : (
          <>
            <div><h3>Bo‘lim qo‘shish</h3><p>Har bir bo‘limga variantli, qisqa javobli yoki ochiq savollarni o‘zingiz qo‘shasiz. Odatda: A — variantli, B — qisqa javobli, C — ochiq topshiriqlar.</p></div>
            <div className="au-skill-buttons">
              {paper.sections.length === 0 && <TemplatePicker onPick={applyTemplate} />}
              <button type="button" className={secondaryButton} onClick={() => addSection("general")}><Plus size={16} /> Bo‘lim qo‘shish</button>
              <button type="button" className="au-link" onClick={() => setMoreSkills(true)}>Ingliz tili bo‘limlari (Listening, Reading…)</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
