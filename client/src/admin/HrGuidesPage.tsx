import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, Eye, FileText, Pencil, PlayCircle, Plus, Trash2, Upload } from "lucide-react";
import {
  createGuide, deleteGuide, getHrStructure, listGuideViewers, listGuides, listTestPapers, updateGuide, uploadGuideFile,
  type GuideAudience, type GuideInput, type GuideViewer, type HrDepartment, type HrGuide, type TestPaper,
} from "../services/hrApi";
import { assetUrl } from "../services/siteApi";
import { GUIDE_AUDIENCE_LABEL, guideVideo } from "../lib/guideMedia";
import { formatIsoDate } from "../services/dates";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

type Form = {
  title: string; description: string; body: string; videoUrl: string; fileUrl: string;
  audience: GuideAudience; departmentId: string; positionId: string; testPaperId: string; published: boolean;
};

const EMPTY: Form = { title: "", description: "", body: "", videoUrl: "", fileUrl: "", audience: "all", departmentId: "", positionId: "", testPaperId: "", published: true };

const fromGuide = (g: HrGuide): Form => ({
  title: g.title, description: g.description ?? "", body: g.body ?? "", videoUrl: g.videoUrl ?? "", fileUrl: g.fileUrl ?? "",
  audience: g.audience, departmentId: g.departmentId ? String(g.departmentId) : "", positionId: g.positionId ? String(g.positionId) : "",
  testPaperId: g.testPaperId ? String(g.testPaperId) : "", published: g.published,
});

const toInput = (f: Form): GuideInput => ({
  title: f.title.trim(), description: f.description.trim() || null, body: f.body.trim() || null,
  videoUrl: f.videoUrl.trim() || null, fileUrl: f.fileUrl.trim() || null, audience: f.audience,
  departmentId: f.departmentId ? Number(f.departmentId) : null, positionId: f.positionId ? Number(f.positionId) : null,
  testPaperId: f.testPaperId ? Number(f.testPaperId) : null, published: f.published,
});

/** Yo'riqnoma: HR xodimlar uchun video (YouTube yoki fayl), matn, PDF va test qo'yadi; xodim Telegram'da ko'radi. */
export default function HrGuidesPage() {
  const [guides, setGuides] = useState<HrGuide[] | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [papers, setPapers] = useState<TestPaper[]>([]);
  const [editing, setEditing] = useState<HrGuide | "new" | null>(null);
  const [viewersOf, setViewersOf] = useState<HrGuide | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try { setGuides(await listGuides()); setError(""); } catch (e) { setError((e as Error).message); setGuides([]); }
  }, []);

  useEffect(() => {
    void load();
    getHrStructure().then(setStructure).catch(() => setStructure([]));
    listTestPapers({ status: "published" }).then(setPapers).catch(() => setPapers([]));
  }, [load]);

  const remove = async (guide: HrGuide) => {
    if (!window.confirm(`«${guide.title}» öçirilsinmi? Yuklangan video va PDF ham öçadi.`)) return;
    try { await deleteGuide(guide.id); await load(); } catch (e) { setError((e as Error).message); }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<BookOpen size={22} />}
        title="Yo‘riqnoma"
        description="Sinovdagi va işdagi xodimlar uçun video, matn va testlar. Xodim ularni Telegram'dagi panelida istalgan payt oçadi."
        actions={<button type="button" className={primaryButton} onClick={() => setEditing("new")}><Plus size={16} />Yo‘riqnoma qöşiş</button>}
      />
      <ErrorNote message={error} />

      {guides === null ? (
        <p className="py-10 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : guides.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white">
          <EmptyState icon={<PlayCircle size={40} />} title="Hali yo‘riqnoma yöq" text="Birinçi videoni qöşing: YouTube havolasini yozing yoki faylni yuklang." />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {guides.map((guide) => <GuideCard key={guide.id} guide={guide} onEdit={() => setEditing(guide)} onViewers={() => setViewersOf(guide)} onDelete={() => void remove(guide)} />)}
        </div>
      )}

      {editing && (
        <GuideDialog
          guide={editing === "new" ? null : editing}
          structure={structure}
          papers={papers}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load(); }}
        />
      )}
      {viewersOf && <ViewersDialog guide={viewersOf} onClose={() => setViewersOf(null)} />}
    </div>
  );
}

function GuideCard({ guide, onEdit, onViewers, onDelete }: { guide: HrGuide; onEdit: () => void; onViewers: () => void; onDelete: () => void }) {
  const video = guideVideo(guide.videoUrl);
  const target = [guide.departmentName, guide.positionName].filter(Boolean).join(" / ") || "Barça bölimlar";
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <div className="relative aspect-video bg-gray-100">
        {video?.kind === "youtube" ? (
          <img src={video.thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : video?.kind === "file" ? (
          <video src={video.src} className="h-full w-full object-cover" preload="metadata" muted />
        ) : (
          <div className="flex h-full items-center justify-center text-gray-400">{guide.body ? <FileText size={36} /> : <BookOpen size={36} />}</div>
        )}
        {video && <PlayCircle size={44} className="absolute inset-0 m-auto text-white drop-shadow" aria-hidden="true" />}
        {!guide.published && <span className="absolute left-3 top-3 rounded-full bg-gray-900/80 px-2.5 py-1 text-xs font-semibold text-white">Qoralama</span>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-bold leading-snug text-gray-900">{guide.title}</h3>
        {guide.description && <p className="line-clamp-2 text-sm text-gray-600">{guide.description}</p>}
        <div className="flex flex-wrap gap-1.5">
          <Badge className="bg-green-50 text-green-700">{GUIDE_AUDIENCE_LABEL[guide.audience]}</Badge>
          <Badge className="bg-gray-100 text-gray-700">{target}</Badge>
          {guide.testTitle && <Badge className="bg-blue-50 text-blue-700">Test: {guide.testTitle}</Badge>}
          {guide.fileUrl && <Badge className="bg-amber-50 text-amber-700">PDF</Badge>}
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-700 hover:text-green-700" onClick={onViewers}>
            <Eye size={16} />{guide.views} kişi körgan
          </button>
          <div className="flex gap-1">
            <button type="button" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Tahrirlaş" onClick={onEdit}><Pencil size={16} /></button>
            <button type="button" className="rounded-lg p-2 text-red-600 hover:bg-red-50" aria-label="Öçiriş" onClick={onDelete}><Trash2 size={16} /></button>
          </div>
        </div>
      </div>
    </article>
  );
}

function GuideDialog({ guide, structure, papers, onClose, onSaved }: {
  guide: HrGuide | null; structure: HrDepartment[]; papers: TestPaper[]; onClose: () => void; onSaved: () => Promise<void>;
}) {
  const [form, setForm] = useState<Form>(guide ? fromGuide(guide) : EMPTY);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<"" | "video" | "document">("");
  const [error, setError] = useState("");
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  const positions = useMemo(() => structure.find((d) => String(d.id) === form.departmentId)?.positions ?? [], [structure, form.departmentId]);
  const testOptions = useMemo(() => (form.departmentId ? papers.filter((p) => String(p.departmentId) === form.departmentId) : papers), [papers, form.departmentId]);
  const video = guideVideo(form.videoUrl);

  const upload = async (kind: "video" | "document", file: File | undefined) => {
    if (!file) return;
    setUploading(kind); setError("");
    try {
      const saved = await uploadGuideFile(kind, file);
      if (kind === "video") set("videoUrl", saved.url); else set("fileUrl", saved.url);
    } catch (e) { setError((e as Error).message); } finally { setUploading(""); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = toInput(form);
    if (input.title.length < 2) return setError("Sarlavhani yozing.");
    if (!input.videoUrl && !input.body && !input.fileUrl && !input.testPaperId) return setError("Video, matn, PDF yoki testdan kamida bittasini qöşing.");
    setBusy(true); setError("");
    try {
      if (guide) await updateGuide(guide.id, input); else await createGuide(input);
      await onSaved();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={guide ? "Yo‘riqnomani tahrirlaş" : "Yangi yo‘riqnoma"} onClose={onClose} onSubmit={(e) => void submit(e)} wide>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Sarlavha</span>
          <input className={inputClass} value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={160} placeholder="Masalan: Birinçi kun: tizimga kiriş va davomat" />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Qisqa izoh (ixtiyoriy)</span>
          <input className={inputClass} value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={600} />
        </label>

        <div className="sm:col-span-2">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Video</span>
          <div className="flex flex-wrap gap-2">
            <input className={`${inputClass} min-w-0 flex-1`} value={form.videoUrl} onChange={(e) => set("videoUrl", e.target.value)} placeholder="YouTube havolasi: https://youtu.be/…" />
            <label className={`${secondaryButton} cursor-pointer`}>
              <Upload size={16} />{uploading === "video" ? "Yuklanmoqda…" : "Fayl yuklaş"}
              <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" disabled={Boolean(uploading)} onChange={(e) => void upload("video", e.target.files?.[0])} />
            </label>
          </div>
          <p className="mt-1 text-xs text-gray-500">YouTube havolasi eng qulayi: xodim telefonida tez oçiladi. Fayl MP4 yoki WEBM, 150 MB gaçha.</p>
          {video?.kind === "youtube" && <img src={video.thumb} alt="Video oldindan körinişi" className="mt-2 aspect-video w-64 rounded-xl object-cover" />}
          {video?.kind === "file" && <video src={video.src} controls className="mt-2 aspect-video w-64 rounded-xl bg-black" />}
          {form.videoUrl && !video && <p className="mt-1 text-xs font-semibold text-amber-700">Havola tanilmadi.</p>}
        </div>

        <label className="block sm:col-span-2">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Matn (ixtiyoriy)</span>
          <textarea className={`${inputClass} min-h-28`} value={form.body} onChange={(e) => set("body", e.target.value)} maxLength={20000} placeholder="Qoidalar, qadamlar, kerakli ma’lumotlar…" />
        </label>

        <div className="sm:col-span-2">
          <span className="mb-1 block text-sm font-semibold text-gray-700">PDF (ixtiyoriy)</span>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${secondaryButton} cursor-pointer`}>
              <Upload size={16} />{uploading === "document" ? "Yuklanmoqda…" : form.fileUrl ? "Boşqa PDF" : "PDF yuklaş"}
              <input type="file" accept="application/pdf" className="hidden" disabled={Boolean(uploading)} onChange={(e) => void upload("document", e.target.files?.[0])} />
            </label>
            {form.fileUrl && (
              <>
                <a href={assetUrl(form.fileUrl)} target="_blank" rel="noreferrer" className="text-sm font-semibold text-green-700 hover:underline">PDF'ni oçiş</a>
                <button type="button" className="text-sm font-semibold text-red-600 hover:underline" onClick={() => set("fileUrl", "")}>Olib taşlaş</button>
              </>
            )}
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Kimga körinadi</span>
          <select className={inputClass} value={form.audience} onChange={(e) => set("audience", e.target.value as GuideAudience)}>
            <option value="all">Hammaga</option>
            <option value="probation">Faqat sinovdagilarga</option>
            <option value="active">Faqat işdagilarga</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Bölim</span>
          <select className={inputClass} value={form.departmentId} onChange={(e) => setForm((c) => ({ ...c, departmentId: e.target.value, positionId: "", testPaperId: "" }))}>
            <option value="">Barça bölimlar</option>
            {structure.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Lavozim</span>
          <select className={inputClass} value={form.positionId} onChange={(e) => set("positionId", e.target.value)} disabled={!form.departmentId}>
            <option value="">{form.departmentId ? "Bölimdagi hamma lavozim" : "Avval bölimni tanlang"}</option>
            {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Test (ixtiyoriy)</span>
          <select className={inputClass} value={form.testPaperId} onChange={(e) => set("testPaperId", e.target.value)}>
            <option value="">Testsiz</option>
            {testOptions.map((p) => <option key={p.id} value={p.id}>{p.title} · {p.departmentName}</option>)}
          </select>
        </label>
        <p className="text-xs text-gray-500 sm:col-span-2">Test xodimning öz bölimidagi nashr qilingan test bölsa, u videodan keyin «Testni işlaş» tugmasini köradi. Natija mashq sifatida, hisobga kirmaydi.</p>

        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 sm:col-span-2">
          <input type="checkbox" checked={form.published} onChange={(e) => set("published", e.target.checked)} />
          Xodimlarga körsatiş (belgilanmasa qoralama bölib qoladi)
        </label>
      </div>
      {error && <div className="mt-4"><ErrorNote message={error} /></div>}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={busy || Boolean(uploading)}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}

function ViewersDialog({ guide, onClose }: { guide: HrGuide; onClose: () => void }) {
  const [items, setItems] = useState<GuideViewer[] | null>(null);
  useEffect(() => { listGuideViewers(guide.id).then(setItems).catch(() => setItems([])); }, [guide.id]);
  return (
    <Dialog title="Kim körgan" description={guide.title} onClose={onClose}>
      {items === null ? (
        <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-500">Hali hech kim oçmagan.</p>
      ) : (
        <ul className="max-h-[55vh] divide-y divide-gray-100 overflow-y-auto">
          {items.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="min-w-0">
                <b className="block truncate text-gray-900">{v.fullName}</b>
                <span className="block text-xs text-gray-500">{[v.filialName, v.status === "probation" ? "Sinovda" : null].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 text-xs text-gray-500">{formatIsoDate(v.lastViewedAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}
