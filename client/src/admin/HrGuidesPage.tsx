import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDown, ArrowLeft, ArrowUp, BookOpen, CalendarClock, FileText, GraduationCap, Pencil, PlayCircle, Plus, Trash2, Upload, Users,
} from "lucide-react";
import {
  addGuideLesson, cancelGuideExam, createGuide, deleteGuide, deleteGuideLesson, getGuide, getGuideExamTakers, getGuideProgress, getHrStructure,
  listGuideExams, listGuides, orderGuideLessons, scheduleGuideExam, updateGuide, updateGuideLesson, uploadGuideFile,
  type CourseKind, type GuideAudience, type GuideExam, type GuideExamTaker, type GuideInput, type GuideLearner, type GuideLesson,
  type HrDepartment, type HrGuide, type HrGuideDetail, type LessonFile, type QuizQuestion,
} from "../services/hrApi";
import { assetUrl } from "../services/siteApi";
import { GUIDE_AUDIENCE_LABEL, guideVideo } from "../lib/guideMedia";
import { formatIsoDate } from "../services/dates";
import { ErrorNote } from "./studentUi";
import QuizEditor from "./QuizEditor";
import { quizError } from "./quizError";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const KIND_LABEL: Record<CourseKind, string> = { public: "Ommaviy", main: "Asosiy" };
const KIND_HINT: Record<CourseKind, string> = {
  public: "Xodim xohlagan payt öqiydi va testlarni işlaydi. Jarima yöq.",
  main: "Oxirida yakuniy imtihon: HR kunini belgilaydi, e’lon oldindan boradi, bir urinish. Ötolmasa jarima.",
};
const todayIso = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Tashkent" });

/** Yo'riqnoma onlayn kurs ko'rinishida: kurslar ro'yxati va tanlangan kurs muharriri. Xodim Telegram'da o'qiydi. */
export default function HrGuidesPage() {
  const [guides, setGuides] = useState<HrGuide[] | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setGuides(await listGuides()); setError(""); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void load(); getHrStructure().then(setStructure).catch(() => setStructure([])); }, [load]);

  if (openId) return <CourseEditor id={openId} structure={structure} onBack={() => { setOpenId(null); void load(); }} />;

  return (
    <div className="space-y-5">
      <PageHeader icon={<BookOpen size={22} />} title="Yo‘riqnoma"
        description="Onlayn kurslar: darslar (video, tavsif, PDF va rasm), har dars oxirida test. Asosiy kursda yakuniy imtihon. Xodim Telegram panelida öqiydi."
        actions={<button type="button" className={primaryButton} onClick={() => setCreating(true)}><Plus size={16} />Kurs qöşiş</button>} />
      <ErrorNote message={error} />
      {guides === null ? <p className="py-10 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        : guides.length === 0 ? (
          <div className="rounded-2xl border border-gray-200 bg-white">
            <EmptyState icon={<BookOpen size={34} />} title="Kurslar yöq" text="Birinçi kursni qöşing: masalan «Birinçi kun» yoki «Menejer standarti»." />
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
                    <Badge className={g.kind === "main" ? "bg-green-100 text-green-800" : "bg-sky-100 text-sky-800"}>{KIND_LABEL[g.kind]}</Badge>
                    {!g.published && <Badge className="bg-gray-100 text-gray-600">Qoralama</Badge>}
                    <Badge className="bg-gray-100 text-gray-600">{GUIDE_AUDIENCE_LABEL[g.audience]}</Badge>
                  </div>
                  <h3 className="font-bold text-gray-900">{g.title}</h3>
                  <p className="text-sm text-gray-500">
                    {g.lessonCount} ta dars · {g.learners ?? 0} xodim{g.positionName ? ` · ${g.positionName}` : g.departmentName ? ` · ${g.departmentName}` : ""}
                  </p>
                  {g.nextExam && <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-700"><CalendarClock size={14} /> Imtihon: {formatIsoDate(g.nextExam)}</p>}
                </div>
              </button>
            ))}
          </div>
        )}
      {creating && <CourseDialog structure={structure} onClose={() => setCreating(false)}
        onSaved={async (saved) => { setCreating(false); await load(); setOpenId(saved.id); }} />}
    </div>
  );
}

type Tab = "lessons" | "exam" | "learners" | "schedule";

function CourseEditor({ id, structure, onBack }: { id: number; structure: HrDepartment[]; onBack: () => void }) {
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
    if (!window.confirm(`«${course.title}» kursi, uning darslari va natijalari öçirilsinmi?`)) return;
    try { await deleteGuide(course.id); onBack(); } catch (e) { setError((e as Error).message); }
  };
  const tabs: { value: Tab; label: string }[] = [
    { value: "lessons", label: `Darslar (${course.lessons.length})` },
    ...(course.kind === "main" ? [{ value: "exam" as const, label: `Yakuniy imtihon (${course.examQuestionTotal})` }, { value: "schedule" as const, label: "Imtihon kunlari" }] : []),
    { value: "learners", label: "Xodimlar natijasi" },
  ];

  return (
    <div className="space-y-5">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900"><ArrowLeft size={16} /> Kurslar</button>
      <section className="flex flex-wrap items-start gap-4 rounded-2xl border border-gray-200 bg-white p-5">
        <div className="grid h-20 w-32 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-green-50 to-slate-100">
          {course.coverUrl ? <img src={assetUrl(course.coverUrl)} alt="" className="h-full w-full object-cover" /> : <GraduationCap size={30} className="text-green-700/60" />}
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap gap-1.5">
            <Badge className={course.kind === "main" ? "bg-green-100 text-green-800" : "bg-sky-100 text-sky-800"}>{KIND_LABEL[course.kind]}</Badge>
            <Badge className={course.published ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}>{course.published ? "Nashr qilingan" : "Qoralama"}</Badge>
            <Badge className="bg-gray-100 text-gray-600">{GUIDE_AUDIENCE_LABEL[course.audience]}{course.positionName ? ` · ${course.positionName}` : course.departmentName ? ` · ${course.departmentName}` : ""}</Badge>
          </div>
          <h2 className="text-xl font-bold text-gray-900">{course.title}</h2>
          {course.description && <p className="text-sm text-gray-600">{course.description}</p>}
          {course.kind === "main" && <p className="text-sm text-gray-600">Ötiş: <b>{course.passPercent ?? "—"} %</b>{course.examDurationMin ? ` · ${course.examDurationMin} daqiqa` : ""}{course.examQuestionCount ? ` · ${course.examQuestionCount} ta savol tuşadi` : ""}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={() => setEditingMeta(true)}><Pencil size={15} /> Sozlamalar</button>
          <button type="button" className={`${secondaryButton} !text-red-600`} onClick={() => void removeCourse()} aria-label="Kursni öçiriş"><Trash2 size={15} /></button>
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
      {tab === "exam" && <ExamQuestions course={course} onSaved={setCourse} />}
      {tab === "schedule" && <ExamSchedule course={course} />}
      {tab === "learners" && <Learners course={course} />}

      {editingMeta && <CourseDialog course={course} structure={structure} onClose={() => setEditingMeta(false)} onSaved={async (saved) => { setEditingMeta(false); setCourse(saved); }} />}
      {lesson && <LessonDialog lesson={lesson === "new" ? null : lesson} onClose={() => setLesson(null)}
        onSave={async (input) => { const saved = lesson === "new" ? await addGuideLesson(course.id, input) : await updateGuideLesson(lesson.id, input); setCourse(saved); setLesson(null); }} />}
    </div>
  );
}

const inputOf = (c: HrGuideDetail | null): GuideInput => ({
  title: c?.title ?? "", description: c?.description ?? null, coverUrl: c?.coverUrl ?? null, kind: c?.kind ?? "public", audience: c?.audience ?? "all",
  departmentId: c?.departmentId ?? null, positionId: c?.positionId ?? null, published: c?.published ?? false, sort: c?.sort,
  passPercent: c?.passPercent ?? null, examQuestionCount: c?.examQuestionCount ?? null, examDurationMin: c?.examDurationMin ?? null,
  examQuestions: c?.examQuestions ?? [],
});

function CourseDialog({ course, structure, onClose, onSaved }: {
  course?: HrGuideDetail; structure: HrDepartment[]; onClose: () => void; onSaved: (saved: HrGuideDetail) => Promise<void>;
}) {
  const [form, setForm] = useState<GuideInput>(() => inputOf(course ?? null));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof GuideInput>(key: K, value: GuideInput[K]) => setForm((c) => ({ ...c, [key]: value }));
  const positions = useMemo(() => structure.find((d) => d.id === form.departmentId)?.positions ?? [], [structure, form.departmentId]);
  const num = (v: string) => (v.trim() ? Number(v) : null);

  const uploadCover = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true); setError("");
    try { set("coverUrl", (await uploadGuideFile("image", file)).url); } catch (e) { setError((e as Error).message); } finally { setUploading(false); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (form.title.trim().length < 2) return setError("Kurs nomini yozing.");
    if (form.kind === "main" && form.published && !form.passPercent) return setError("Asosiy kursga ötiş foizini yozing.");
    setBusy(true); setError("");
    try {
      const input = { ...form, title: form.title.trim(), description: form.description?.trim() || null };
      await onSaved(course ? await updateGuide(course.id, input) : await createGuide({ ...input, published: false }));
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={course ? "Kurs sozlamalari" : "Yangi kurs"} onClose={onClose} onSubmit={(e) => void submit(e)} wide>
      <ErrorNote message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2"><span className="mb-1 block text-sm font-semibold text-gray-700">Kurs nomi</span>
          <input className={inputClass} value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={160} placeholder="Masalan: Menejer standarti" />
        </label>
        <label className="block sm:col-span-2"><span className="mb-1 block text-sm font-semibold text-gray-700">Qisqa tavsif</span>
          <textarea className={`${inputClass} min-h-16`} value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={600} />
        </label>
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-sm font-semibold text-gray-700">Turi</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["public", "main"] as const).map((k) => (
              <label key={k} className={`cursor-pointer rounded-xl border p-3 ${form.kind === k ? "border-green-600 bg-green-50" : "border-gray-200"}`}>
                <span className="flex items-center gap-2 font-semibold text-gray-900"><input type="radio" name="kind" checked={form.kind === k} onChange={() => set("kind", k)} className="accent-green-700" />{KIND_LABEL[k]}</span>
                <span className="mt-1 block text-xs text-gray-600">{KIND_HINT[k]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {form.kind === "main" && (
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
            <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Ötiş foizi</span>
              <input type="number" min={1} max={100} className={inputClass} value={form.passPercent ?? ""} onChange={(e) => set("passPercent", num(e.target.value))} placeholder="70" />
            </label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Neça savol tuşadi</span>
              <input type="number" min={1} max={200} className={inputClass} value={form.examQuestionCount ?? ""} onChange={(e) => set("examQuestionCount", num(e.target.value))} placeholder="hammasi" />
            </label>
            <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Vaqt (daqiqa)</span>
              <input type="number" min={1} max={240} className={inputClass} value={form.examDurationMin ?? ""} onChange={(e) => set("examDurationMin", num(e.target.value))} placeholder="cheklanmagan" />
            </label>
            <p className="text-xs text-gray-500 sm:col-span-3">Jarima summasini superadmin «Jarimalar» sahifasida qöyadi.</p>
          </div>
        )}
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Kimga</span>
          <select className={inputClass} value={form.audience} onChange={(e) => set("audience", e.target.value as GuideAudience)}>
            {(Object.keys(GUIDE_AUDIENCE_LABEL) as GuideAudience[]).map((a) => <option key={a} value={a}>{GUIDE_AUDIENCE_LABEL[a]}</option>)}
          </select>
        </label>
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Bölim</span>
          <select className={inputClass} value={form.departmentId ?? ""} onChange={(e) => setForm((c) => ({ ...c, departmentId: e.target.value ? Number(e.target.value) : null, positionId: null }))}>
            <option value="">Hamma bölim</option>
            {structure.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Lavozim</span>
          <select className={inputClass} value={form.positionId ?? ""} disabled={!form.departmentId} onChange={(e) => set("positionId", e.target.value ? Number(e.target.value) : null)}>
            <option value="">Hamma lavozim</option>
            {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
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
        {course && (
          <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 sm:col-span-2">
            <input type="checkbox" checked={form.published} onChange={(e) => set("published", e.target.checked)} className="accent-green-700" /> Nashr qiliş (xodimlarga körinadi)
          </label>
        )}
      </div>
      <button type="submit" disabled={busy} className={`${primaryButton} w-full justify-center`}>{busy ? "Saqlanmoqda…" : course ? "Saqlaş" : "Kurs yaratiş va darslarga ötiş"}</button>
    </Dialog>
  );
}

function LessonDialog({ lesson, onClose, onSave }: { lesson: GuideLesson | null; onClose: () => void; onSave: (input: { title: string; description: string | null; videoUrl: string | null; files: LessonFile[]; quiz: QuizQuestion[] }) => Promise<void> }) {
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [description, setDescription] = useState(lesson?.description ?? "");
  const [videoUrl, setVideoUrl] = useState(lesson?.videoUrl ?? "");
  const [files, setFiles] = useState<LessonFile[]>(lesson?.files ?? []);
  const [quiz, setQuiz] = useState<QuizQuestion[]>(lesson?.quiz ?? []);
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
        const kind = file.type === "application/pdf" ? "document" : "image";
        const saved = await uploadGuideFile(kind, file);
        added.push({ url: saved.url, name: file.name.replace(/\.[^.]+$/, "").slice(0, 120) || (kind === "document" ? "Hujjat" : "Rasm") });
      }
      setFiles((c) => [...c, ...added].slice(0, 10));
    } catch (e) { setError((e as Error).message); } finally { setUploading(""); }
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 2) return setError("Dars nomini yozing.");
    const qe = quizError(quiz);
    if (qe) return setError(qe);
    if (!videoUrl.trim() && !description.trim() && files.length === 0 && quiz.length === 0) return setError("Video, tavsif, fayl yoki testdan kamida bittasini qöşing.");
    setBusy(true); setError("");
    try { await onSave({ title: title.trim(), description: description.trim() || null, videoUrl: videoUrl.trim() || null, files, quiz }); }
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
      <div><span className="mb-1 block text-sm font-semibold text-gray-700">Fayllar: PDF va rasm</span>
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
          <label className={`${secondaryButton} cursor-pointer`}><Upload size={15} />{uploading === "file" ? "Yuklanmoqda…" : "PDF yoki rasm qöşiş"}
            <input type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" disabled={Boolean(uploading)} onChange={(e) => void uploadDocs(e.target.files)} />
          </label>
        )}
      </div>
      <div><span className="mb-1 block text-sm font-semibold text-gray-700">Dars testi (maşq, jarima yöq)</span>
        <QuizEditor value={quiz} onChange={setQuiz} max={50} />
      </div>
      <button type="submit" disabled={busy || Boolean(uploading)} className={`${primaryButton} w-full justify-center`}>{busy ? "Saqlanmoqda…" : "Darsni saqlaş"}</button>
    </Dialog>
  );
}

function ExamQuestions({ course, onSaved }: { course: HrGuideDetail; onSaved: (c: HrGuideDetail) => void }) {
  const [questions, setQuestions] = useState<QuizQuestion[]>(course.examQuestions);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const save = async () => {
    const qe = quizError(questions);
    if (qe) return setNote(qe);
    setBusy(true); setNote("");
    try { onSaved(await updateGuide(course.id, { ...inputOf(course), examQuestions: questions })); setNote("Saqlandi."); }
    catch (e) { setNote((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <section className="space-y-4 rounded-2xl border border-gray-200 bg-white p-5">
      <p className="text-sm text-gray-600">Bu savollar faqat yakuniy imtihonda tuşadi (aralaştirib{course.examQuestionCount ? `, ${course.examQuestionCount} tasi` : ""}). Ötiş: {course.passPercent ?? "—"} %. Xodim bir marta topşiradi.</p>
      <QuizEditor value={questions} onChange={setQuestions} max={200} />
      <div className="flex items-center gap-3">
        <button type="button" disabled={busy} onClick={() => void save()} className={primaryButton}>{busy ? "Saqlanmoqda…" : "Savollarni saqlaş"}</button>
        {note && <span className={`text-sm ${note === "Saqlandi." ? "text-green-700" : "text-red-600"}`}>{note}</span>}
      </div>
    </section>
  );
}

const TAKER_STATUS: Record<GuideExamTaker["status"], string> = { pending: "Kutilmoqda", started: "Boşlagan", done: "Topşirgan", missed: "Topşirmadi" };

function ExamSchedule({ course }: { course: HrGuideDetail }) {
  const [exams, setExams] = useState<GuideExam[] | null>(null);
  const [date, setDate] = useState("");
  const [notifyDays, setNotifyDays] = useState("3");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [openExam, setOpenExam] = useState<GuideExam | null>(null);
  const [takers, setTakers] = useState<GuideExamTaker[] | null>(null);
  const load = useCallback(() => { listGuideExams(course.id).then(setExams).catch((e: Error) => setError(e.message)); }, [course.id]);
  useEffect(load, [load]);
  useEffect(() => { if (openExam) getGuideExamTakers(openExam.id).then(setTakers).catch((e: Error) => setError(e.message)); }, [openExam]);

  const schedule = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    try {
      const r = await scheduleGuideExam(course.id, { examDate: date, notifyDays: Number(notifyDays) || 0, note: note.trim() || null });
      setDate(""); setNote(""); load();
      window.alert(`Imtihon belgilandi: ${r.takers} ta xodim. E’lon imtihondan ${notifyDays} kun oldin Telegram'ga boradi.`);
    } catch (e) { setError((e as Error).message); }
  };
  const cancel = async (exam: GuideExam) => {
    if (!window.confirm(`${formatIsoDate(exam.examDate)} imtihoni bekor qilinsinmi? E’lon olgan xodimlarga xabar boradi.`)) return;
    try { await cancelGuideExam(exam.id); load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <section className="space-y-4">
      <form onSubmit={(e) => void schedule(e)} className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-5 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Imtihon kuni</span>
          <input type="date" required min={todayIso()} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">E’lon neça kun oldin</span>
          <input type="number" min={0} max={30} required className={inputClass} value={notifyDays} onChange={(e) => setNotifyDays(e.target.value)} />
        </label>
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Izoh (e’longa qöşiladi)</span>
          <input className={inputClass} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: soat 10:00 gaça topşiring" />
        </label>
        <button type="submit" className={primaryButton}><CalendarClock size={15} /> Belgilaş</button>
        <p className="text-xs text-gray-500 sm:col-span-4">Kurs kimga bölsa hammasiga belgilanadi. Imtihon kuni ertalab eslatma boradi. Kuni ötguncha topşirmagan xodim ötolmagan hisoblanadi.</p>
      </form>
      <ErrorNote message={error} />
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {exams === null ? <p className="p-6 text-center text-sm text-gray-500">Yuklanmoqda…</p> : exams.length === 0 ? <p className="p-6 text-center text-sm text-gray-500">Hali imtihon belgilanmagan.</p> : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="px-4 py-3">Kuni</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3 text-right">Xodim</th><th className="px-4 py-3 text-right">Topşirgan</th><th className="px-4 py-3 text-right">Ötgan</th><th className="px-4 py-3 text-right">Topşirmadi</th><th className="px-4 py-3" /></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {exams.map((x) => (
                <tr key={x.id}>
                  <td className="px-4 py-3 font-semibold">{formatIsoDate(x.examDate)}</td>
                  <td className="px-4 py-3">{x.status === "cancelled" ? <Badge className="bg-gray-100 text-gray-600">Bekor qilingan</Badge> : x.announcedAt ? <Badge className="bg-green-50 text-green-700">E’lon qilingan</Badge> : <Badge className="bg-amber-50 text-amber-700">E’lon {x.notifyDays} kun oldin</Badge>}</td>
                  <td className="px-4 py-3 text-right">{x.takers}</td><td className="px-4 py-3 text-right">{x.done}</td>
                  <td className="px-4 py-3 text-right text-green-700">{x.passed}</td><td className="px-4 py-3 text-right text-red-600">{x.missed}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <button type="button" className="text-xs font-semibold text-green-700 hover:underline" onClick={() => { setTakers(null); setOpenExam(x); }}>Natijalar</button>
                    {x.status === "scheduled" && x.examDate >= todayIso() && <button type="button" className="ml-3 text-xs font-semibold text-red-600 hover:underline" onClick={() => void cancel(x)}>Bekor qiliş</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {openExam && (
        <Dialog title={`Imtihon natijalari: ${formatIsoDate(openExam.examDate)}`} onClose={() => setOpenExam(null)} wide>
          {takers === null ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : (
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-2">Xodim</th><th className="py-2">Holat</th><th className="py-2 text-right">Natija</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {takers.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2">{t.fullName}{t.filialName && <span className="block text-xs text-gray-500">{t.filialName}</span>}</td>
                    <td className="py-2">{TAKER_STATUS[t.status]}</td>
                    <td className={`py-2 text-right font-semibold ${t.passed ? "text-green-700" : t.passed === false ? "text-red-600" : "text-gray-500"}`}>{t.percent != null ? `${t.percent} %` : "—"}{t.passed === false && " · ötolmadi"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Dialog>
      )}
    </section>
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
        <EmptyState icon={<Users size={34} />} title="Xodim yöq" text="Bu kurs kimga bölsa, şu xodimlar şu yerda körinadi." />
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
