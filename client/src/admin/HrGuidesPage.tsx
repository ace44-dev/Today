import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowDown, ArrowLeft, ArrowUp, BookOpen, ClipboardCheck, FileText, GraduationCap, Pencil, PlayCircle, Plus, Trash2, Upload, Users, Wand2,
} from "lucide-react";
import {
  addGuideLesson, createGuide, deleteGuide, deleteGuideLesson, getGuide, getGuideProgress, getHrStructure,
  listGuides, orderGuideLessons, updateGuide, updateGuideLesson, uploadGuideFile,
  type GuideAudience, type GuideInput, type GuideLearner, type GuideLesson,
  type HrDepartment, type HrGuide, type HrGuideDetail, type LessonFile, type QuizQuestion,
} from "../services/hrApi";
import { assetUrl } from "../services/siteApi";
import { GUIDE_AUDIENCE_LABEL, guideVideo } from "../lib/guideMedia";
import { formatIsoDate } from "../services/dates";
import { ErrorNote } from "./studentUi";
import QuizEditor from "./QuizEditor";
import { cleanQuiz, quizError } from "./quizError";
import QuestionFileTools from "../components/QuestionFileTools";
import { QUESTION_RULE } from "../components/questionFormat";
import { adminApi } from "../services/adminApi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";
import HrGuideExams from "./HrGuideExams";


/**
 * Yo'riqnoma: har lavozimning o'z bo'limi (Moliyachi, Sotuv menejeri...) va darslari. Ko'proq bilishi kerak
 * bo'lgan lavozimga bo'lim yaratishda boshqa lavozim yo'riqnomalari qo'shiladi (masalan menejerga Moliya).
 * "Hamma xodim uchun" bo'limlar hammaga ko'rinadi. Xodim Telegram'da o'qiydi.
 */
export default function HrGuidesPage() {
  const [guides, setGuides] = useState<HrGuide[] | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"sections" | "exams">(() => (new URLSearchParams(window.location.search).get("view") === "exams" ? "exams" : "sections"));
  const [examCreating, setExamCreating] = useState(false);

  const load = useCallback(async () => {
    try { setGuides(await listGuides()); setError(""); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); getHrStructure().then(setStructure).catch(() => setStructure([])); }, [load]);

  if (openId) return <CourseEditor id={openId} guides={guides ?? []} structure={structure} onBack={() => { setOpenId(null); void load(); }} />;

  return (
    <div className="space-y-5">
      <PageHeader icon={<BookOpen size={22} />} title="Yo‘riqnoma"
        description={view === "sections" ? "Har lavozimga öz yo‘riqnomasi: video, tavsif, fayllar va dars testi. Xodim Telegram'da öqiydi, bu jarimasiz." : "Yo‘riqnoma darslaridan imtihon: mavzu va savol sonini tanlaysiz, savollar dars testlaridan olinadi. Ötolmagan yoki kirmaganga jarima yoziladi."}
        actions={view === "sections"
          ? <button type="button" className={primaryButton} onClick={() => setCreating(true)}><Plus size={16} />Bölim qöşiş</button>
          : <button type="button" className={primaryButton} onClick={() => setExamCreating(true)}><ClipboardCheck size={16} />Imtihon olish</button>} />
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {([["sections", "Bölimlar va darslar"], ["exams", "Imtihonlar"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${view === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>
      {view === "exams" ? <HrGuideExams creating={examCreating} onCloseCreate={() => setExamCreating(false)} /> : <>
      <ErrorNote message={error} />
      {guides === null ? <p className="py-10 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        : guides.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white">
            <EmptyState icon={<BookOpen size={34} />} title="Bölimlar yöq" text="Birinçi bölimni qöşing: masalan «Birinçi kun», «Moliya» yoki «Sotuv standarti»." />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {guides.map((g) => (
              <button key={g.id} type="button" onClick={() => setOpenId(g.id)}
                className="overflow-hidden rounded-2xl border border-gray-200 bg-white text-left transition hover:border-green-300 hover:shadow-sm">
                <div className="grid aspect-[16/7] place-items-center bg-gradient-to-br from-green-50 to-slate-100">
                  {g.coverUrl ? <img src={assetUrl(g.coverUrl)} alt="" className="h-full w-full object-cover" /> : <GraduationCap size={40} className="text-green-700/60" />}
                </div>
                <div className="space-y-2 p-4">
                  <div className="flex flex-wrap gap-1.5">
                    {!g.published && <Badge className="bg-gray-100 text-gray-600">Qoralama</Badge>}
                    {g.audience !== "all" && <Badge className="bg-gray-100 text-gray-600">{GUIDE_AUDIENCE_LABEL[g.audience]}</Badge>}
                    {g.forAll && <Badge className="bg-green-50 text-green-800">Hamma xodim uçun</Badge>}
                  </div>
                  <h3 className="font-bold text-gray-900">{g.title}</h3>
                  <p className="text-sm text-gray-500">{g.lessonCount} ta dars · {g.learners ?? 0} xodim</p>
                  <OwnerLine guide={g} />
                </div>
              </button>
            ))}
          </div>
        )}
      </>}
      {creating && <CourseDialog guides={guides ?? []} structure={structure} onClose={() => setCreating(false)}
        onSaved={async (saved) => { setCreating(false); await load(); setOpenId(saved.id); }} />}
    </div>
  );
}

/** Bo'lim kimniki va unga qo'shilgan boshqa lavozim yo'riqnomalari. */
function OwnerLine({ guide }: { guide: HrGuide }) {
  if (guide.forAll) return null;
  return (
    <div className="space-y-0.5 text-xs text-gray-500">
      {guide.positionName == null && <p className="font-semibold text-amber-700">Lavozim tanlanmagan: heç kimga körinmaydi</p>}
      {guide.includeNames.length > 0 && <p>Qöşimça öqiydi: {guide.includeNames.join(", ")}</p>}
    </div>
  );
}

type Tab = "lessons" | "learners";

function CourseEditor({ id, guides, structure, onBack }: { id: number; guides: HrGuide[]; structure: HrDepartment[]; onBack: () => void }) {
  const [course, setCourse] = useState<HrGuideDetail | null>(null);
  const [tab, setTab] = useState<Tab>("lessons");
  const [editingMeta, setEditingMeta] = useState(false);
  const [lesson, setLesson] = useState<GuideLesson | "new" | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setCourse(await getGuide(id)); setError(""); } catch (e) { setError((e as Error).message); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  if (!course) return <div className="space-y-4"><ErrorNote message={error} /><p className="py-10 text-center text-sm text-gray-500">Yuklanmoqda…</p></div>;

  const run = async (action: () => Promise<HrGuideDetail | unknown>) => {
    setError("");
    try {
      const result = await action();
      if (result && typeof result === "object" && "lessons" in result) setCourse(result as HrGuideDetail); else await load();
    } catch (e) { setError((e as Error).message); }
  };
  const move = (index: number, dir: -1 | 1) => {
    const ids = course.lessons.map((l) => l.id);
    const j = index + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    void run(() => orderGuideLessons(course.id, ids));
  };
  const removeCourse = async () => {
    if (!window.confirm(`«${course.title}» bölimi, uning darslari va natijalari öçirilsinmi?`)) return;
    try { await deleteGuide(course.id); onBack(); } catch (e) { setError((e as Error).message); }
  };
  const tabs: { value: Tab; label: string }[] = [
    { value: "lessons", label: `Darslar (${course.lessons.length})` },
    { value: "learners", label: "Xodimlar natijasi" },
  ];

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900"><ArrowLeft size={16} /> Bölimlar</button>
      <section className="flex flex-wrap items-start gap-4 rounded-2xl border border-gray-200 bg-white p-5">
        <div className="grid h-20 w-32 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-green-50 to-slate-100">
          {course.coverUrl ? <img src={assetUrl(course.coverUrl)} alt="" className="h-full w-full object-cover" /> : <GraduationCap size={30} className="text-green-700/60" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            <Badge className={course.published ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}>{course.published ? "Nashr qilingan" : "Qoralama"}</Badge>
            {course.audience !== "all" && <Badge className="bg-gray-100 text-gray-600">{GUIDE_AUDIENCE_LABEL[course.audience]}</Badge>}
          </div>
          <h2 className="text-xl font-bold text-gray-900">{course.title}</h2>
          {course.description && <p className="text-sm text-gray-600">{course.description}</p>}
          <OwnerLine guide={course} />
        </div>
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={() => setEditingMeta(true)}><Pencil size={15} /> Sozlamalar</button>
          <button type="button" className={`${secondaryButton} !text-red-600`} onClick={() => void removeCourse()} aria-label="Bölimni öçiriş"><Trash2 size={15} /></button>
        </div>
      </section>
      <ErrorNote message={error} />
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.value} type="button" aria-pressed={tab === t.value} onClick={() => setTab(t.value)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${tab === t.value ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{t.label}</button>
        ))}
      </div>

      {tab === "lessons" && (
        <section className="space-y-3">
          {course.lessons.length === 0 && <div className="rounded-2xl border border-gray-200 bg-white"><EmptyState icon={<PlayCircle size={34} />} title="Darslar yöq" text="Birinçi darsni qöşing: video, tavsif, fayllar va test." /></div>}
          {course.lessons.map((l, i) => {
            const video = guideVideo(l.videoUrl);
            return (
              <article key={l.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-green-100 font-bold text-green-800">{i + 1}</span>
                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-gray-100">
                  {video?.kind === "youtube" ? <img src={video.thumb} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-gray-400">{video ? <PlayCircle size={22} /> : <FileText size={22} />}</div>}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-gray-900">{l.title}</h3>
                  <p className="text-xs text-gray-500">{[video && "video", l.description && "tavsif", l.files.length > 0 && `${l.files.length} ta fayl`, l.quiz.length > 0 && `${l.quiz.length} ta test savoli`].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="Yuqoriga" disabled={i === 0} onClick={() => move(i, -1)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-30"><ArrowUp size={15} /></button>
                  <button type="button" aria-label="Pastga" disabled={i === course.lessons.length - 1} onClick={() => move(i, 1)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-30"><ArrowDown size={15} /></button>
                  <button type="button" aria-label="Darsni tahrirlaş" onClick={() => setLesson(l)} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"><Pencil size={15} /></button>
                  <button type="button" aria-label="Darsni öçiriş" onClick={() => { if (window.confirm(`«${l.title}» darsi öçirilsinmi?`)) void run(() => deleteGuideLesson(l.id)); }} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={15} /></button>
                </div>
              </article>
            );
          })}
          <button type="button" className={primaryButton} onClick={() => setLesson("new")}><Plus size={16} /> Dars qöşiş</button>
        </section>
      )}
      {tab === "learners" && <Learners course={course} />}

      {editingMeta && <CourseDialog course={course} guides={guides} structure={structure} onClose={() => setEditingMeta(false)} onSaved={async (saved) => { setEditingMeta(false); setCourse(saved); }} />}
      {lesson && <LessonDialog lesson={lesson === "new" ? null : lesson} onClose={() => setLesson(null)}
        onSave={async (input) => { const saved = lesson === "new" ? await addGuideLesson(course.id, input) : await updateGuideLesson(lesson.id, input); setCourse(saved); setLesson(null); }} />}
    </div>
  );
}

const inputOf = (c: HrGuideDetail | null): GuideInput => ({
  title: c?.title ?? "", description: c?.description ?? null, coverUrl: c?.coverUrl ?? null, kind: "public", audience: c?.audience ?? "all",
  forAll: c?.forAll ?? false, positionId: c?.positionId ?? null, includePositionIds: c?.includePositionIds ?? [], published: c?.published ?? false, sort: c?.sort,
  // Yakuniy imtihon yo'q (yo'riqnoma jarimasiz): bu maydonlar doim bo'sh.
  passPercent: null, examQuestionCount: null, examDurationMin: null, examQuestions: [],
});

function CourseDialog({ course, guides, structure, onClose, onSaved }: {
  course?: HrGuideDetail; guides: HrGuide[]; structure: HrDepartment[]; onClose: () => void; onSaved: (saved: HrGuideDetail) => Promise<void>;
}) {
  const [form, setForm] = useState<GuideInput>(() => inputOf(course ?? null));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof GuideInput>(key: K, value: GuideInput[K]) => setForm((c) => ({ ...c, [key]: value }));
  // Har lavozimga bitta yo'riqnoma: boshqa bo'limi bor lavozim qayta tanlanmaydi.
  const taken = new Set(guides.filter((g) => !g.forAll && g.id !== course?.id && g.positionId != null).map((g) => g.positionId as number));

  const uploadCover = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true); setError("");
    try { set("coverUrl", (await uploadGuideFile("image", file)).url); } catch (e) { setError((e as Error).message); } finally { setUploading(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.forAll && form.positionId == null) return setError("Kimning yo‘riqnomasi: lavozimni tanlang yoki «Hamma xodim uçun» ni belgilang.");
    if (form.forAll && form.title.trim().length < 2) return setError("Bölim nomini yozing (masalan «Birinçi kun»).");
    setBusy(true); setError("");
    try {
      const input = { ...form, title: form.title.trim(), description: form.description?.trim() || null };
      await onSaved(course ? await updateGuide(course.id, input) : await createGuide({ ...input, published: false }));
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={course ? "Bölim sozlamalari" : "Yangi bölim"} onClose={onClose} onSubmit={(e) => void submit(e)} wide>
      <ErrorNote message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="mb-1 block text-sm font-semibold text-gray-700">Kimning yo‘riqnomasi</span>
          <select className={inputClass} value={form.forAll ? "all" : form.positionId ?? ""}
            onChange={(e) => { const v = e.target.value; setForm((c) => ({ ...c, forAll: v === "all", positionId: v === "all" || v === "" ? null : Number(v) })); }}>
            <option value="" disabled>Lavozimni tanlang</option>
            <option value="all">Hamma xodim uçun (masalan «Birinçi kun»)</option>
            {structure.filter((d) => d.positions.length > 0).map((d) => (
              <optgroup key={d.id} label={d.name}>{d.positions.map((p) => (
                <option key={p.id} value={p.id} disabled={taken.has(p.id)}>{p.name}{taken.has(p.id) ? " (yo‘riqnomasi bor)" : ""}</option>
              ))}</optgroup>
            ))}
          </select>
        </label>
        {form.forAll && (
          <label className="block sm:col-span-2"><span className="mb-1 block text-sm font-semibold text-gray-700">Bölim nomi</span>
            <input className={inputClass} value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={160} placeholder="Masalan: Birinçi kun" />
          </label>
        )}
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Xodim holati</span>
          <select className={inputClass} value={form.audience} onChange={(e) => set("audience", e.target.value as GuideAudience)}>
            {(Object.keys(GUIDE_AUDIENCE_LABEL) as GuideAudience[]).map((a) => <option key={a} value={a}>{GUIDE_AUDIENCE_LABEL[a]}</option>)}
          </select>
        </label>
        <div><span className="mb-1 block text-sm font-semibold text-gray-700">Muqova rasmi</span>
          <div className="flex items-center gap-2">
            <label className={`${secondaryButton} cursor-pointer`}><Upload size={15} />{uploading ? "Yuklanmoqda…" : form.coverUrl ? "Almaştiriş" : "Rasm yuklaş"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploading} onChange={(e) => void uploadCover(e.target.files?.[0])} />
            </label>
            {form.coverUrl && <button type="button" className="text-xs font-semibold text-red-600" onClick={() => set("coverUrl", null)}>Olib taşlaş</button>}
          </div>
        </div>
        {!form.forAll && <IncludePicker structure={structure} ownerId={form.positionId} value={form.includePositionIds}
          onChange={(ids) => set("includePositionIds", ids)} />}
        {course && (
          <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 sm:col-span-2">
            <input type="checkbox" checked={form.published} onChange={(e) => set("published", e.target.checked)} className="accent-green-700" /> Nashr qiliş (xodimlarga körinadi)
          </label>
        )}
      </div>
      <button type="submit" disabled={busy} className={`${primaryButton} w-full justify-center`}>{busy ? "Saqlanmoqda…" : course ? "Saqlaş" : "Bölim yaratiş va darslarga ötiş"}</button>
    </Dialog>
  );
}

function LessonDialog({ lesson, onClose, onSave }: { lesson: GuideLesson | null; onClose: () => void; onSave: (input: { title: string; description: string | null; videoUrl: string | null; files: LessonFile[]; quiz: QuizQuestion[] }) => Promise<void> }) {
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [description, setDescription] = useState(lesson?.description ?? "");
  const [videoUrl, setVideoUrl] = useState(lesson?.videoUrl ?? "");
  const [files, setFiles] = useState<LessonFile[]>(lesson?.files ?? []);
  const [quiz, setQuiz] = useState<QuizQuestion[]>(lesson?.quiz ?? []);
  const [notice, setNotice] = useState("");
  const [uploading, setUploading] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const video = guideVideo(videoUrl);

  const uploadVideo = async (file: File | undefined) => {
    if (!file) return;
    setUploading("video"); setError("");
    try { setVideoUrl((await uploadGuideFile("video", file)).url); } catch (e) { setError((e as Error).message); } finally { setUploading(""); }
  };
  const uploadDocs = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading("file"); setError("");
    try {
      const added: LessonFile[] = [];
      for (const file of Array.from(list)) {
        const kind = file.type === "application/pdf" ? "document" : file.type.startsWith("image/") ? "image" : "office";
        const saved = await uploadGuideFile(kind, file);
        added.push({ url: saved.url, name: file.name.replace(/\.[^.]+$/, "").slice(0, 120) || (kind === "image" ? "Rasm" : "Hujjat") });
      }
      setFiles((c) => [...c, ...added].slice(0, 10));
    } catch (e) { setError((e as Error).message); } finally { setUploading(""); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 2) return setError("Dars nomini yozing.");
    const cleaned = cleanQuiz(quiz);
    const qe = quizError(cleaned);
    if (qe) return setError(qe);
    if (!videoUrl.trim() && !description.trim() && files.length === 0 && quiz.length === 0) return setError("Video, tavsif, fayl yoki testdan kamida bittasini qöşing.");
    setBusy(true); setError("");
    try { await onSave({ title: title.trim(), description: description.trim() || null, videoUrl: videoUrl.trim() || null, files, quiz: cleaned }); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={lesson ? "Darsni tahrirlaş" : "Yangi dars"} onClose={onClose} onSubmit={(e) => void submit(e)} wide>
      <ErrorNote message={error} />
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Dars nomi</span>
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Masalan: 1-dars. Tizimga kiriş" />
      </label>
      <div><span className="mb-1 block text-sm font-semibold text-gray-700">Video</span>
        <div className="flex flex-wrap gap-2">
          <input className={`${inputClass} min-w-0 flex-1`} value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="YouTube havolasi: https://youtu.be/…" />
          <label className={`${secondaryButton} cursor-pointer`}><Upload size={15} />{uploading === "video" ? "Yuklanmoqda…" : "Fayl yuklaş"}
            <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" disabled={Boolean(uploading)} onChange={(e) => void uploadVideo(e.target.files?.[0])} />
          </label>
        </div>
        <p className="mt-1 text-xs text-gray-500">Xodim videoni oxirigaça körgandan keyin dars testi oçiladi.</p>
        {video?.kind === "youtube" && <img src={video.thumb} alt="Video oldindan körinişi" className="mt-2 aspect-video w-56 rounded-xl object-cover" />}
        {video?.kind === "file" && <video src={video.src} controls className="mt-2 aspect-video w-56 rounded-xl bg-black" />}
        {videoUrl && !video && <p className="mt-1 text-xs font-semibold text-amber-700">Havola tanilmadi.</p>}
      </div>
      <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Tavsif (video ostida körinadi)</span>
        <textarea className={`${inputClass} min-h-28`} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={20000} placeholder="Dars nima haqida, qadamlar, eslatmalar…" />
      </label>
      <div><span className="mb-1 block text-sm font-semibold text-gray-700">Fayllar: PDF, Word, Excel, prezentatsiya, rasm</span>
        <ul className="mb-2 space-y-1">
          {files.map((f, i) => (
            <li key={f.url} className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-1.5 text-sm">
              <FileText size={14} className="shrink-0 text-gray-500" />
              <input aria-label="Fayl nomi" className="min-w-0 flex-1 bg-transparent outline-none" value={f.name} maxLength={120} onChange={(e) => setFiles((c) => c.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <a href={assetUrl(f.url)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-green-700">Oçiş</a>
              <button type="button" aria-label="Faylni olib taşlaş" onClick={() => setFiles((c) => c.filter((_, j) => j !== i))} className="text-red-600"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
        {files.length < 10 && (
          <label className={`${secondaryButton} cursor-pointer`}><Upload size={15} />{uploading === "file" ? "Yuklanmoqda…" : "Fayl qöşiş"}
            <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp,.docx,.xlsx,.pptx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation" className="hidden" disabled={Boolean(uploading)} onChange={(e) => void uploadDocs(e.target.files)} />
          </label>
        )}
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-gray-700">Dars testi (maşq, jarima yöq) <span className="font-normal text-gray-400">{quiz.length} / 50</span></span>
          <div className="flex flex-wrap items-center gap-2">
            <QuestionFileTools title={title || "Dars testi"} questions={quiz} limit={50}
              onImport={(added, note) => { setQuiz((c) => [...c, ...added.map(({ text, options, correct }) => ({ text, options, correct }))].slice(0, 50)); setNotice(note); }} />
          </div>
        </div>
        <p className="text-xs text-gray-500">{QUESTION_RULE} Faylni «Yuklaş» bilan yuboring yoki pastdagi oynaga nusxa qöyib «Savollarga aylantiriş» ni bosing.</p>
        <PasteQuestions disabled={quiz.length >= 50} onImport={(added, note) => { setQuiz((c) => [...c, ...added].slice(0, 50)); setNotice(note); }} />
        {notice && <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800" role="status">{notice}</p>}
        <QuizEditor value={quiz} onChange={setQuiz} max={50} />
      </div>
      <button type="submit" disabled={busy || Boolean(uploading)} className={`${primaryButton} w-full justify-center`}>{busy ? "Saqlanmoqda…" : "Darsni saqlaş"}</button>
    </Dialog>
  );
}

function Learners({ course }: { course: HrGuideDetail }) {
  const [rows, setRows] = useState<GuideLearner[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getGuideProgress(course.id).then(setRows).catch((e: Error) => setError(e.message)); }, [course.id]);
  const total = course.lessons.length;
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <ErrorNote message={error} />
      {rows === null ? <p className="p-6 text-center text-sm text-gray-500">Yuklanmoqda…</p> : rows.length === 0 ? (
        <EmptyState icon={<Users size={34} />} title="Xodim yöq" text="Bu bölim kimlarga belgilangan bölsa, şu xodimlar şu yerda körinadi." />
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-3">Xodim</th><th className="px-4 py-3">Darslar</th><th className="px-4 py-3 text-right">Testlar ortaça</th><th className="px-4 py-3 text-right">Oxirgi faollik</th></tr></thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => {
              const pct = total ? Math.round((r.done / total) * 100) : 0;
              return (
                <tr key={r.id}>
                  <td className="px-4 py-3"><b className="text-gray-900">{r.fullName}</b><span className="block text-xs text-gray-500">{[r.positionName, r.filialName].filter(Boolean).join(" · ")}</span></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2"><div className="h-2 w-28 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-green-600" style={{ width: `${pct}%` }} /></div><span className="text-xs text-gray-600">{r.done}/{total}</span></div>
                  </td>
                  <td className="px-4 py-3 text-right">{r.quizAvg != null ? `${r.quizAvg} %` : "—"}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{r.lastActivity ? formatIsoDate(r.lastActivity.slice(0, 10)) : "boşlamagan"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/**
 * Qo'shimcha lavozimlar: shu bo'lim egasi o'z yo'riqnomasi bilan birga belgilangan lavozimlarning yo'riqnomasini
 * ham ko'radi. Yo'riqnomasi hali yo'q lavozim ham tanlanadi: keyin yaratilsa o'zi ko'rinadi.
 */
function IncludePicker({ structure, ownerId, value, onChange }: { structure: HrDepartment[]; ownerId: number | null; value: number[]; onChange: (ids: number[]) => void }) {
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const departments = structure.map((d) => ({ ...d, positions: d.positions.filter((p) => p.id !== ownerId) })).filter((d) => d.positions.length > 0);
  return (
    <div className="sm:col-span-2">
      <span className="mb-1 block text-sm font-semibold text-gray-700">Boşqa lavozim yo‘riqnomasini qöşiş</span>
      <p className="mb-2 text-xs text-gray-500">Köproq bilişi kerak bölsa belgilang. Yo‘riqnomasi hali yaratilmagan lavozimni ham tanlaş mumkin: yaratilganda özi körinadi.</p>
      <div className="max-h-60 space-y-2.5 overflow-y-auto rounded-xl border border-gray-200 p-3">
        {departments.map((d) => (
          <div key={d.id}>
            <p className="mb-1.5 text-xs font-semibold text-gray-500">{d.name}</p>
            <div className="flex flex-wrap gap-1.5">
              {d.positions.map((p) => {
                const on = value.includes(p.id);
                return (
                  <button key={p.id} type="button" aria-pressed={on} onClick={() => toggle(p.id)}
                    className={`rounded-full border px-3 py-1.5 text-sm font-medium transition ${on ? "border-green-700 bg-green-50 text-green-800" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{p.name}</button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Matndan test: savollarni nusxa qo'yib yuboradi, server (AI) savol, variant va to'g'ri javobga ajratadi. */
function PasteQuestions({ disabled, onImport }: { disabled: boolean; onImport: (added: QuizQuestion[], note: string) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const convert = async () => {
    if (text.trim().length < 10) return setError("Avval savollarni yozing yoki nusxa qöying.");
    setBusy(true); setError("");
    try {
      const body = new FormData();
      body.append("file", new Blob([text], { type: "text/plain" }), "savollar.txt");
      const res = await adminApi<{ questions: Array<QuizQuestion & { needsReview?: boolean }>; skipped: number }>("/tests/files/import", { method: "POST", body });
      if (!res.questions.length) return setError("Savol topilmadi. Namuna PDF dagi tartibda yozing.");
      const review = res.questions.filter((q) => q.needsReview).length;
      onImport(res.questions.map(({ text: t, options, correct }) => ({ text: t, options, correct })),
        `${res.questions.length} ta savol qöşildi${review ? `, ${review} tasining javobini tekşiring` : ""}.`);
      setText("");
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2 rounded-xl border border-dashed border-gray-300 p-3">
      <textarea className={`${inputClass} min-h-24`} value={text} onChange={(e) => setText(e.target.value)} disabled={disabled || busy}
        placeholder={"1. Ish kuni soat neçada boşlanadi?\nA) 08:00\nB) 09:00 *\nC) 10:00\n\nTö‘g‘ri javob yoniga * qöying."} aria-label="Savollar matni" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={secondaryButton} disabled={disabled || busy || !text.trim()} onClick={() => void convert()}><Wand2 size={15} />{busy ? "Ajratilmoqda…" : "Savollarga aylantiriş"}</button>
        {error && <span className="text-sm text-red-600">{error}</span>}
      </div>
    </div>
  );
}
