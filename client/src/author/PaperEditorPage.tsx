import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, ChevronUp, CircleCheck, ClipboardPaste, FileAudio, ImagePlus, LoaderCircle, Plus, Save, Send, TriangleAlert, Trash2, Wand2 } from "lucide-react";
import { getPaper, savePaper, setPaperStatus, type Paper, type PaperKind, type PaperQuestion, type PaperQuestionKind, type PaperSection, type PaperSkill } from "../services/academicApi";
import { assetUrl, uploadFile, UPLOAD_LIMIT_MB } from "../services/siteApi";
import { isModuleSubdomain } from "../services/subdomains";
import RichText from "../components/RichText";
import { hasMath } from "../lib/mathText";
import { Dialog, inputClass, primaryButton, secondaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { KIND_LABEL, SKILL_HINT, SKILL_LABEL, STATUS_LABEL, isEnglishSubject, newQuestion, newSection, parseQuestions } from "./authorUi";
import { PAPER_TEMPLATES, templateById } from "./paperTemplates";
import { KIND_NAME, answerText, kindsFor, questionProblem } from "./kinds";
import McqFields from "./kinds/McqFields";
import MultiFields from "./kinds/MultiFields";
import ShortFields from "./kinds/ShortFields";
import { pageOfPaper, paperPath } from "./paperPages";

const SKILLS = Object.keys(SKILL_LABEL) as PaperSkill[];
function AudioField({ value, onChange, onApplyAll }: { value: string | null; onChange: (url: string | null) => void; onApplyAll?: (url: string) => void }) {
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
        {value && onApplyAll && <button type="button" className={secondaryButton} onClick={() => onApplyAll(value)} title="Shu audioni boshqa Listening bo‘limlariga ham qo‘yadi">Barcha Listening bo‘limlariga</button>}
        {value && <button type="button" className="au-icon-btn is-danger" title="Audioni olib tashlash" aria-label="Audioni olib tashlash" onClick={() => onChange(null)}><Trash2 size={16} /></button>}
      </div>
      {error && <p className="au-field-error" role="alert">{error}</p>}
    </div>
  );
}

const FORMULA_SNIPPETS: { label: string; title: string; text: string }[] = [
  { label: "x²", title: "Daraja", text: "$x^2$" },
  { label: "a/b", title: "Kasr", text: "$\\frac{a}{b}$" },
  { label: "√", title: "Ildiz", text: "$\\sqrt{x}$" },
  { label: "x₁", title: "Indeks", text: "$x_1$" },
  { label: "≤", title: "Kichik yoki teng", text: "$\\leq$" },
  { label: "π", title: "Pi", text: "$\\pi$" },
];

/** Savolga rasm (chizma, grafik, jadval) yuklash. Rasm ham audio kabi `/uploads/...` ga saqlanadi. */
function ImageField({ value, onChange }: { value: string | null | undefined; onChange: (url: string | null) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function pick(file: File | undefined) {
    if (!file) return;
    if (file.size > UPLOAD_LIMIT_MB.image * 1024 * 1024) { setError(`Rasm ${UPLOAD_LIMIT_MB.image} MB dan oshmasligi kerak.`); return; }
    setBusy(true); setError("");
    try { onChange((await uploadFile("image", file)).url); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Rasm yuklanmadi."); }
    finally { setBusy(false); }
  }
  return (
    <div className="au-image">
      {value && <img src={assetUrl(value)} alt="Savol rasmi" />}
      <div className="au-audio-row">
        <label className={secondaryButton} aria-disabled={busy}>
          {busy ? <LoaderCircle size={16} className="spin" /> : <ImagePlus size={16} />} {value ? "Rasmni almashtirish" : "Rasm qo‘shish"}
          <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" hidden disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {value && <button type="button" className="au-icon-btn is-danger" title="Rasmni olib tashlash" aria-label="Rasmni olib tashlash" onClick={() => onChange(null)}><Trash2 size={16} /></button>}
        {!value && <span className="au-hint">JPG, PNG yoki WEBP, {UPLOAD_LIMIT_MB.image} MB gacha</span>}
      </div>
      {error && <p className="au-field-error" role="alert">{error}</p>}
    </div>
  );
}

/** Savolda nima yetishmaydi (null: hammasi joyida). Ochiq topshiriq faqat matn talab qiladi. */
const OPEN_PLACEHOLDER: Record<PaperSkill, string> = {
  general: "Topshiriq matni",
  listening: "Topshiriq matni",
  reading: "Topshiriq matni",
  writing: "Yozma topshiriq mavzusi (masalan: Some people think… Discuss both views and give your opinion.)",
  speaking: "Gapirish mavzusi yoki savoli (masalan: Describe a place you like to visit.)",
};
const OPEN_HINT: Record<PaperSkill, string> = {
  general: "Ochiq javobni examiner qo‘lda baholaydi.",
  listening: "Ochiq javobni examiner qo‘lda baholaydi.",
  reading: "Ochiq javobni examiner qo‘lda baholaydi.",
  writing: "O‘quvchi shu mavzu bo‘yicha matn yozadi. Hozircha examiner qo‘lda baholaydi.",
  speaking: "O‘quvchi javobini og‘zaki beradi. AI baholashi hali ulanmagan, hozircha examiner baholaydi.",
};

const previewText = (q: PaperQuestion) => q.prompt.replace(/\s+/g, " ").trim().slice(0, 160) || "(savol matni bo‘sh)";

function QuestionEditor({ id, index, question, skill, open, onToggle, onChange, onRemove, onMove, onApplyOptions }: { id: string; index: number; question: PaperQuestion; skill: PaperSkill; onApplyOptions?: (options: string[]) => void; open: boolean; onToggle: () => void; onChange: (q: PaperQuestion) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void }) {
  const kinds = kindsFor(skill);
  const group = useId();
  const set = (patch: Partial<PaperQuestion>) => onChange({ ...question, ...patch });
  function setKind(kind: PaperQuestionKind) {
    onChange({ ...newQuestion(kind), prompt: question.prompt, imageUrl: question.imageUrl, points: kind === "open" ? 9 : question.points, needsReview: question.needsReview, sourcePage: question.sourcePage, confidence: question.confidence });
  }
  const options = question.options ?? [];
  const promptRef = useRef<HTMLTextAreaElement>(null);
  function insertFormula(snippet: string) {
    const box = promptRef.current;
    const at = box ? box.selectionStart : question.prompt.length;
    const end = box ? box.selectionEnd : at;
    const next = question.prompt.slice(0, at) + snippet + question.prompt.slice(end);
    set({ prompt: next });
    requestAnimationFrame(() => { box?.focus(); box?.setSelectionRange(at + snippet.length, at + snippet.length); });
  }
  const showPreview = hasMath(question.prompt) || options.some(hasMath) || (question.answer ? hasMath(question.answer) : false);
  const problem = questionProblem(question);

  if (!open) {
    return (
      <div id={id} className={`au-qrow${question.needsReview ? " is-review" : ""}${problem ? " is-bad" : ""}`}>
        <button type="button" className="au-qrow-main" aria-expanded="false" onClick={onToggle} title="Ochib tahrirlash">
          <span className="au-q-num">{index + 1}</span>
          <span className="au-qrow-text">{previewText(question)}</span>
          <span className="au-qrow-badges">
            {question.imageUrl && <i className="is-img" title="Rasm bor"><ImagePlus size={13} /></i>}
            {hasMath(question.prompt) && <i title="Formula bor">∑</i>}
            {question.needsReview && <i className="is-review" title="Tekshirilishi kerak"><TriangleAlert size={13} /></i>}
            {problem && <i className="is-bad" title={problem}>!</i>}
          </span>
          <span className="au-chip">{KIND_NAME[question.kind]}</span>
          <span className={`au-qrow-ans${problem ? " is-bad" : ""}`} title="To‘g‘ri javob">{answerText(question)}</span>
        </button>
        <div className="au-q-tools">
          <button type="button" className="au-icon-btn" aria-label="Yuqoriga" onClick={() => onMove(-1)}><ChevronUp size={15} /></button>
          <button type="button" className="au-icon-btn" aria-label="Pastga" onClick={() => onMove(1)}><ChevronDown size={15} /></button>
          <button type="button" className="au-icon-btn is-danger" aria-label="Savolni o‘chirish" onClick={onRemove}><Trash2 size={15} /></button>
        </div>
      </div>
    );
  }

  return (
    <div id={id} className={`au-q${question.needsReview ? " is-review" : ""}`}>
      {question.needsReview && (
        <div className="au-review">
          <TriangleAlert size={16} />
          <span>AI tekshirishni so‘raydi{question.sourcePage ? ` · PDF ${question.sourcePage}-sahifa` : ""}{typeof question.confidence === "number" ? ` · ishonch ${Math.round(question.confidence * 100)}%` : ""}. Savol va to‘g‘ri javobni PDF bilan solishtiring.</span>
          <button type="button" className="au-review-ok" onClick={() => set({ needsReview: false })}><CircleCheck size={15} /> Tasdiqlash</button>
        </div>
      )}
      <div className="au-q-head">
        <button type="button" className="au-q-num is-btn" aria-expanded="true" aria-label={`${index + 1}-savolni yig‘ish`} title="Yig‘ish" onClick={onToggle}>{index + 1}</button>
        {kinds.length > 1 ? (
          <select className="au-select" value={question.kind} onChange={(e) => setKind(e.target.value as PaperQuestionKind)} aria-label="Savol turi">{kinds.map((k) => <option key={k} value={k}>{KIND_NAME[k]}</option>)}</select>
        ) : <span className="au-chip">{KIND_NAME[question.kind]}</span>}
        <label className="au-points">{question.kind === "open" ? "Maks. ball" : "Ball"}<input type="number" min={1} max={100} value={question.points} onChange={(e) => set({ points: Number(e.target.value) })} /></label>
        <div className="au-q-tools">
          <button type="button" className="au-icon-btn" aria-label="Yuqoriga" onClick={() => onMove(-1)}><ChevronUp size={16} /></button>
          <button type="button" className="au-icon-btn" aria-label="Pastga" onClick={() => onMove(1)}><ChevronDown size={16} /></button>
          <button type="button" className="au-icon-btn is-danger" aria-label="Savolni o‘chirish" onClick={onRemove}><Trash2 size={16} /></button>
        </div>
      </div>
      {skill !== "writing" && skill !== "speaking" && <div className="au-formula-bar" role="group" aria-label="Formula qo‘shish">
        {FORMULA_SNIPPETS.map((f) => <button key={f.label} type="button" title={`${f.title}: ${f.text}`} onClick={() => insertFormula(f.text)}>{f.label}</button>)}
        <span className="au-hint">Formula <code>$...$</code> orasiga yoziladi</span>
      </div>}
      <textarea ref={promptRef} maxLength={2000} className={`${inputClass} au-textarea`} rows={question.kind === "open" ? 3 : 2} value={question.prompt} onChange={(e) => set({ prompt: e.target.value })} placeholder={question.kind === "open" ? OPEN_PLACEHOLDER[skill] : "Savol matni"} aria-label="Savol matni" />
      <ImageField value={question.imageUrl} onChange={(imageUrl) => set({ imageUrl })} />
      {showPreview && (
        <div className="au-preview" aria-label="Savol ko‘rinishi">
          <span className="au-label">Ko‘rinishi</span>
          <p><RichText text={question.prompt} /></p>
          {question.kind === "mcq" && options.map((o, i) => <p key={i} className="au-preview-opt"><b>{String.fromCharCode(65 + i)}.</b> <RichText text={o} /></p>)}
        </div>
      )}
      {question.kind === "mcq" && <McqFields question={question} set={set} group={group} onApplyOptions={onApplyOptions} />}
      {question.kind === "multi" && <MultiFields question={question} set={set} group={group} />}
      {question.kind === "short" && <ShortFields question={question} set={set} group={group} />}
      {question.kind === "open" && <p className="au-hint">{OPEN_HINT[skill]} (maksimal ball: {question.points})</p>}
    </div>
  );
}

type Jump = { section: number; question: number | null; tick: number };

function SectionEditor({ section, index, total, jump, listeningCount, onApplyAudio, onChange, onRemove, onMove }: { section: PaperSection; index: number; total: number; jump: Jump | null; listeningCount: number; onApplyAudio: (url: string) => void; onChange: (s: PaperSection) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void }) {
  const [open, setOpen] = useState(true);
  const [openQ, setOpenQ] = useState<number | null>(null);
  const [expandAll, setExpandAll] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [addPassage, setAddPassage] = useState(false);
  const parsed = pasteText.trim() ? parseQuestions(pasteText) : null;
  const set = (patch: Partial<PaperSection>) => onChange({ ...section, ...patch });
  const setQuestions = (questions: PaperQuestion[]) => set({ questions });
  const moveQuestion = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= section.questions.length) return;
    const next = [...section.questions];
    [next[i], next[j]] = [next[j], next[i]];
    setQuestions(next);
    if (openQ === i) setOpenQ(j); else if (openQ === j) setOpenQ(i);
  };
  /** Moslashtirish: bir xil variantlar ro'yxatini bo'limdagi hamma variantli savolga qo'llaydi (to'g'ri javoblar saqlanadi). */
  const applyOptionsToAll = (options: string[]) => setQuestions(section.questions.map((x) => (x.kind === "mcq" ? { ...x, options: [...options], correctIndex: x.correctIndex !== null && x.correctIndex < options.length ? x.correctIndex : null } : x)));
  const removeQuestion = (i: number) => {
    setQuestions(section.questions.filter((_, j) => j !== i));
    setOpenQ((cur) => (cur === null ? null : cur === i ? null : cur > i ? cur - 1 : cur));
  };
  const addQuestion = () => {
    setQuestions([...section.questions, newQuestion(auto ? "mcq" : "open")]);
    showQuestion(section.questions.length);
  };
  const auto = section.skill !== "writing" && section.skill !== "speaking";
  const points = section.questions.reduce((sum, q) => sum + q.points, 0);
  const canPaste = auto;
  /** Raqam tugmalari faqat uzun bo'limda yoki muammoli savol bo'lsa kerak: qisqa ro'yxatda pastdagi qatorlarning o'zi yetadi. */
  const expandLink = section.questions.length > 1 ? <button type="button" className="au-link" onClick={() => { setExpandAll(!expandAll); setOpenQ(null); }}>{expandAll ? "Hammasini yig‘ish" : "Hammasini ochish"}</button> : null;
  const showNav = section.questions.length > 12 || (section.questions.length > 1 && section.questions.some((q) => questionProblem(q) || q.needsReview));
  const showQuestion = (i: number) => {
    setOpen(true); setOpenQ(i);
    window.setTimeout(() => document.getElementById(`q-${index}-${i}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
  };
  useEffect(() => {
    if (!jump || jump.section !== index) return;
    setOpen(true);
    if (jump.question === null) window.setTimeout(() => document.getElementById(`sec-${index}`)?.scrollIntoView({ block: "start", behavior: "smooth" }), 60);
    else { setOpenQ(jump.question); window.setTimeout(() => document.getElementById(`q-${index}-${jump.question}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 80); }
  }, [jump, index]);

  return (
    <section id={`sec-${index}`} className={`au-section is-${section.skill}`}>
      <header className="au-section-head">
        <button type="button" className="au-collapse" aria-expanded={open} aria-label={open ? "Yig‘ish" : "Ochish"} onClick={() => setOpen(!open)}>{open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</button>
        {section.skill !== "general" && <span className={`au-skill is-${section.skill}`}>{SKILL_LABEL[section.skill]}</span>}
        <input className="au-title-input" maxLength={160} value={section.title} onChange={(e) => set({ title: e.target.value })} placeholder="Bo‘lim nomi" aria-label="Bo‘lim nomi" />
        <span className="au-section-meta">{section.questions.length} savol · {points} ball</span>
        <div className="au-q-tools">
          <button type="button" className="au-icon-btn" aria-label="Bo‘limni yuqoriga" disabled={index === 0} onClick={() => onMove(-1)}><ChevronUp size={16} /></button>
          <button type="button" className="au-icon-btn" aria-label="Bo‘limni pastga" disabled={index === total - 1} onClick={() => onMove(1)}><ChevronDown size={16} /></button>
          <button type="button" className="au-icon-btn is-danger" aria-label="Bo‘limni o‘chirish" onClick={() => { if (section.questions.length === 0 || window.confirm(`“${section.title || SKILL_LABEL[section.skill]}” bo‘limi va ${section.questions.length} ta savolni o‘chirasizmi?`)) onRemove(); }}><Trash2 size={16} /></button>
        </div>
      </header>

      {open && (
        <div className="au-section-body">
          {section.skill !== "general" && <p className="au-hint">{SKILL_HINT[section.skill]}</p>}
          <div className="au-grid-2">
            <label>Davomiylik, daqiqa<input className={inputClass} type="number" min={1} max={600} value={section.durationMin ?? ""} onChange={(e) => set({ durationMin: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Ko‘rsatma (o‘quvchiga)<input className={inputClass} maxLength={2000} value={section.instructions} onChange={(e) => set({ instructions: e.target.value })} placeholder="Masalan: Barcha savollarga javob bering" /></label>
          </div>
          {section.skill === "listening" && <AudioField value={section.audioUrl} onChange={(audioUrl) => set({ audioUrl })} onApplyAll={listeningCount > 1 ? onApplyAudio : undefined} />}
          {(section.skill === "reading" || section.skill === "listening") && (
            <label>{section.skill === "reading" ? "Matn (passage)" : "Transkript (ixtiyoriy, o‘quvchiga ko‘rsatilmaydi)"}
              <textarea className={`${inputClass} au-textarea`} maxLength={20000} rows={section.skill === "reading" ? 8 : 3} value={section.passage} onChange={(e) => set({ passage: e.target.value })} />
            </label>
          )}
          {section.skill === "general" && (section.passage || addPassage ? (
            <label>Matn (ixtiyoriy, savollar ustida ko‘rinadi)
              <textarea className={`${inputClass} au-textarea`} maxLength={20000} rows={6} value={section.passage} onChange={(e) => set({ passage: e.target.value })} placeholder="Masalan: Tarix yoki ona tili savollari uchun o‘qish matni" />
            </label>
          ) : (
            <button type="button" className="au-link" onClick={() => setAddPassage(true)}>+ Matn qo‘shish (savollar shu matnga bo‘lsa)</button>
          ))}

          {showNav && (
            <div className="au-qbar">
              <div className="au-qnav" role="group" aria-label="Savollar navigatori">
                {section.questions.map((q, i) => {
                  const bad = questionProblem(q);
                  return <button key={i} type="button" className={`${openQ === i ? "is-on " : ""}${bad ? "is-bad " : q.needsReview ? "is-review " : ""}`.trim()} title={bad ?? (q.needsReview ? "Tekshirilishi kerak" : previewText(q))} onClick={() => showQuestion(i)}>{i + 1}</button>;
                })}
              </div>
              {expandLink}
            </div>
          )}
          <div className="au-questions">
            {section.questions.map((q, i) => (
              <QuestionEditor key={i} id={`q-${index}-${i}`} index={i} question={q} skill={section.skill} open={expandAll || openQ === i}
                onToggle={() => { if (expandAll) { setExpandAll(false); setOpenQ(i); } else setOpenQ(openQ === i ? null : i); }}
                onChange={(next) => setQuestions(section.questions.map((x, j) => (j === i ? next : x)))}
                onRemove={() => removeQuestion(i)}
                onMove={(dir) => moveQuestion(i, dir)}
                onApplyOptions={section.questions.length > 1 ? applyOptionsToAll : undefined} />
            ))}
            {section.questions.length === 0 && <p className="au-empty">Bu bo‘limda hali savol yo‘q.</p>}
          </div>
          <div className="au-add-row">
            <button type="button" className={secondaryButton} onClick={addQuestion}><Plus size={16} /> {auto ? "Savol qo‘shish" : "Topshiriq qo‘shish"}</button>
            {canPaste && <button type="button" className={secondaryButton} onClick={() => { setPasteText(""); setPasting(true); }}><ClipboardPaste size={16} /> Matndan qo‘shish</button>}
            {!showNav && expandLink}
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

function TemplatePicker({ subject, onPick }: { subject: string; onPick: (id: string) => void }) {
  const [value, setValue] = useState("");
  const chosen = templateById(value);
  return (
    <div className="au-template-picker">
      <select className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} aria-label="Shablon">
        <option value="">Shablon tanlang…</option>
        {PAPER_TEMPLATES.filter((item) => item.subjects.includes(subject)).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <button type="button" className={primaryButton} disabled={!chosen} onClick={() => onPick(value)}><Wand2 size={16} /> Qo‘llash</button>
      {chosen && <p className="au-hint">{chosen.hint}</p>}
    </div>
  );
}

export default function PaperEditorPage() {
  const { id, slug } = useParams();
  const navigate = useNavigate();
  const base = isModuleSubdomain("author") ? "" : "/author";
  const [paper, setPaper] = useState<Paper | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const draft = useRef<Paper | null>(null);
  const importing = paper?.importStatus === "processing";
  const [jump, setJump] = useState<Jump | null>(null);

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

  // Eski `/papers/:id` manzili: varaq o'z imtihon sahifasiga ko'chiriladi, chap menyuda shu sahifa faol bo'ladi.
  const ownPage = paper ? pageOfPaper(paper) : null;
  useEffect(() => {
    if (!slug && paper && ownPage && !dirty) navigate(paperPath(base, paper), { replace: true });
  }, [slug, paper, ownPage, dirty, base, navigate]);

  if (!paper) return <div className="au-page">{error ? <ErrorNote message={error} /> : <p className="au-empty">Yuklanmoqda…</p>}<Link to={slug ? `${base}/exams/${slug}` : `${base}/exams`} className="au-link"><ArrowLeft size={16} /> Ro‘yxatga qaytish</Link></div>;

  const backPage = pageOfPaper(paper);
  const addSection = (skill: PaperSkill) => {
    const fresh = newSection(skill);
    if (skill !== "general") {
      const n = paper.sections.filter((s) => s.skill === skill).length + 1;
      fresh.title = `${SKILL_LABEL[skill]} · ${skill === "writing" ? "Task" : skill === "reading" ? "Passage" : "Part"} ${n}`;
    }
    setSections([...paper.sections, fresh]);
  };
  const applyTemplate = (id: string) => {
    const chosen = templateById(id);
    if (!chosen) return;
    touch({ sections: chosen.sections(paper.subject), format: chosen.id, ...(chosen.durationMin && !paper.durationMin ? { durationMin: chosen.durationMin } : {}) });
  };
  const moveSection = (i: number, dir: -1 | 1) => { const j = i + dir; if (j < 0 || j >= paper.sections.length) return; const next = [...paper.sections]; [next[i], next[j]] = [next[j], next[i]]; setSections(next); };
  const totalQuestions = paper.sections.reduce((n, s) => n + s.questions.length, 0);
  const totalPoints = paper.sections.reduce((n, s) => n + s.questions.reduce((m, q) => m + q.points, 0), 0);
  const english = isEnglishSubject(paper.subject) || paper.sections.some((s) => s.skill !== "general");
  const reviewCount = paper.sections.reduce((n, s) => n + s.questions.filter((q) => q.needsReview).length, 0);
  const listeningCount = paper.sections.filter((s) => s.skill === "listening").length;
  const go = (section: number, question: number | null) => setJump({ section, question, tick: Date.now() });
  const firstWhere = (test: (q: PaperQuestion) => boolean) => {
    for (const [si, sec] of paper.sections.entries()) { const qi = sec.questions.findIndex(test); if (qi >= 0) return { si, qi }; }
    return null;
  };
  const emptySection = paper.sections.findIndex((sec) => sec.questions.length === 0);
  const noAudioSection = paper.sections.findIndex((sec) => sec.skill === "listening" && !sec.audioUrl);
  const incompleteCount = paper.sections.reduce((n, sec) => n + sec.questions.filter((q) => questionProblem(q)).length, 0);
  const firstReview = firstWhere((q) => !!q.needsReview);
  const firstIncomplete = firstWhere((q) => questionProblem(q) !== null);
  const hasProblems = !importing && paper.sections.length > 0 && (emptySection >= 0 || noAudioSection >= 0 || reviewCount > 0 || incompleteCount > 0);
  const applyAudioAll = (url: string) => setSections(paper.sections.map((sec) => (sec.skill === "listening" ? { ...sec, audioUrl: url } : sec)));
  const confirmAllReview = () => setSections(paper.sections.map((sec) => ({ ...sec, questions: sec.questions.map((q) => (q.needsReview ? { ...q, needsReview: false } : q)) })));

  return (
    <div className="au-page">
      <div className="au-editor-bar">
        <Link to={backPage ? `${base}/exams/${backPage.slug}` : `${base}/exams`} className="au-back"><ArrowLeft size={16} /> {backPage?.label ?? "Varaqlar"}</Link>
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
          <label className="is-wide">Imtihon nomi<input className={inputClass} maxLength={160} value={paper.title} onChange={(e) => touch({ title: e.target.value })} /></label>
          <label>Turi<select className={inputClass} value={paper.kind} onChange={(e) => touch({ kind: e.target.value as PaperKind })}>{(Object.keys(KIND_LABEL) as PaperKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
          <div className="au-fixed" title="Fan sahifadan olinadi va o‘zgarmaydi"><span className="au-label">Fan</span><b>{paper.subject}</b>{templateById(paper.format) && <small>{templateById(paper.format)?.label}</small>}</div>
          <label>Umumiy davomiylik, daqiqa<input className={inputClass} type="number" min={1} max={600} value={paper.durationMin ?? ""} onChange={(e) => touch({ durationMin: e.target.value ? Number(e.target.value) : null })} /></label>
          <label className="is-wide">Tavsif (ixtiyoriy)<input className={inputClass} maxLength={2000} value={paper.description} onChange={(e) => touch({ description: e.target.value })} placeholder="Kimlar uchun, qanday o‘tkaziladi" /></label>
        </div>
        <p className="au-summary">{paper.sections.length} bo‘lim · {totalQuestions} savol · {totalPoints} ball</p>
      </section>

      {hasProblems && (
        <section className="au-check" aria-label="Nashr qilishdan oldin">
          <b>Nashr qilishdan oldin</b>
          <ul>
            {noAudioSection >= 0 && <li><span>Listening bo‘limiga audio yuklanmagan{listeningCount > 1 ? ` (${paper.sections.filter((sec) => sec.skill === "listening" && !sec.audioUrl).length} ta bo‘lim)` : ""}</span><button type="button" onClick={() => go(noAudioSection, null)}>Ko‘rsatish</button></li>}
            {emptySection >= 0 && <li><span>Savolsiz bo‘lim bor: «{paper.sections[emptySection].title || SKILL_LABEL[paper.sections[emptySection].skill]}»</span><button type="button" onClick={() => go(emptySection, null)}>Ko‘rsatish</button></li>}
            {incompleteCount > 0 && firstIncomplete && <li><span>{incompleteCount} ta savol to‘liq emas (matn, variant yoki to‘g‘ri javob yo‘q)</span><button type="button" onClick={() => go(firstIncomplete.si, firstIncomplete.qi)}>Birinchisiga o‘tish</button></li>}
            {reviewCount > 0 && firstReview && <li><span>{reviewCount} ta savol AI tomonidan tekshirishga qo‘yilgan</span><button type="button" onClick={() => go(firstReview.si, firstReview.qi)}>Birinchisiga o‘tish</button><button type="button" onClick={() => { if (window.confirm(`${reviewCount} ta savolni tekshirmasdan tasdiqlaysizmi? Avval ko‘rib chiqish tavsiya etiladi.`)) confirmAllReview(); }}>Hammasini tasdiqlash</button></li>}
          </ul>
        </section>
      )}

      {paper.sections.map((section, i) => (
        <SectionEditor key={i} section={section} index={i} total={paper.sections.length} jump={jump} listeningCount={listeningCount} onApplyAudio={applyAudioAll}
          onChange={(next) => setSections(paper.sections.map((s, j) => (j === i ? next : s)))}
          onRemove={() => setSections(paper.sections.filter((_, j) => j !== i))}
          onMove={(dir) => moveSection(i, dir)} />
      ))}

      <section className="au-card au-add-sections">
        {english ? (
          <>
            <div><h3>Qism qo‘shish</h3><p>Har bir Part, Passage yoki Task alohida qism: o‘z audiosi, matni va savollari bor.</p></div>
            <div className="au-skill-buttons">
              {SKILLS.map((skill) => <button key={skill} type="button" className={secondaryButton} onClick={() => addSection(skill)}><Plus size={16} /> {skill === "general" ? "Test bo‘limi" : `${SKILL_LABEL[skill]} ${skill === "writing" ? "Task" : skill === "reading" ? "Passage" : "Part"}`}</button>)}
              {paper.sections.length === 0 && <TemplatePicker subject={paper.subject} onPick={applyTemplate} />}
            </div>
          </>
        ) : (
          <>
            <div><h3>Bo‘lim qo‘shish</h3><p>Bo‘limga variantli, qisqa javobli yoki ochiq savollarni qo‘shasiz.</p></div>
            <div className="au-skill-buttons">
              {paper.sections.length === 0 && <TemplatePicker subject={paper.subject} onPick={applyTemplate} />}
              <button type="button" className={secondaryButton} onClick={() => addSection("general")}><Plus size={16} /> Bo‘lim qo‘shish</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
