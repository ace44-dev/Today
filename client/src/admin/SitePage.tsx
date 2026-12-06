import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Globe, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import FileUpload from "./FileUpload";
import { ErrorNote } from "./studentUi";
import {
  assetUrl,
  addGalleryItem,
  createSiteTeacher,
  deleteGalleryItem,
  deleteSiteTeacher,
  getGallery,
  type GalleryItem,
  getAdminSiteTeachers,
  getSiteInfo,
  updateSiteInfo,
  updateSiteTeacher,
  type SiteInfo,
  type SiteTeacher,
} from "../services/siteApi";

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

/** Asosiy saytdagi o'qituvchilar (rasmi bilan) va aloqa ma'lumotlarini superadmin shu yerdan boshqaradi. */
export default function SitePage() {
  const [teachers, setTeachers] = useState<SiteTeacher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<SiteTeacher | "new" | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setTeachers(await getAdminSiteTeachers());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O‘qituvchilarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function remove(teacher: SiteTeacher) {
    if (!window.confirm(`${teacher.name} saytdan o‘chirilsinmi?`)) return;
    try {
      await deleteSiteTeacher(teacher.id);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O‘chirib bo‘lmadi.");
    }
  }

  async function toggle(teacher: SiteTeacher) {
    try {
      await updateSiteTeacher(teacher.id, { isActive: !teacher.isActive });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yangilab bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><Globe size={24} /></span>
        <div>
          <h2>Sayt ma’lumotlari</h2>
          <p>Asosiy saytdagi o‘qituvchilar va aloqa ma’lumotlari.</p>
        </div>
        <button type="button" onClick={() => setEditing("new")} className="ml-auto inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
          <Plus size={16} /> Yangi o‘qituvchi
        </button>
      </div>

      <ErrorNote message={error} />

      <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-gray-500">O‘qituvchilar</h3>
      {loading ? (
        <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : teachers.length === 0 ? (
        <p className="rounded-2xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">Hozircha o‘qituvchi yo‘q.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {teachers.map((teacher) => (
            <article key={teacher.id} className={`overflow-hidden rounded-2xl border border-gray-200 bg-white ${teacher.isActive ? "" : "opacity-60"}`}>
              <div className="aspect-[4/5] bg-gray-50">
                {teacher.imageUrl && <img src={assetUrl(teacher.imageUrl)} alt={teacher.name} loading="lazy" className="h-full w-full object-cover object-top" />}
              </div>
              <div className="space-y-1 p-4">
                <strong className="block text-gray-900">{teacher.name}</strong>
                <span className="block text-xs text-gray-500">{teacher.subject || "—"} · {teacher.experience || "—"}</span>
                <span className="block text-xs text-gray-500">{teacher.tag || "—"}</span>
                <div className="flex flex-wrap gap-2 pt-3">
                  <button type="button" onClick={() => setEditing(teacher)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50"><Pencil size={13} /> Tahrirlash</button>
                  <button type="button" onClick={() => void toggle(teacher)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{teacher.isActive ? "Yashirish" : "Ko‘rsatish"}</button>
                  <button type="button" onClick={() => void remove(teacher)} aria-label={`${teacher.name} ni o‘chirish`} className="rounded-lg border border-red-200 px-3 py-2 text-red-600 hover:bg-red-50"><Trash2 size={13} /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ContactCard />
      <GalleryCard />

      {editing && (
        <TeacherDialog
          teacher={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function TeacherDialog({ teacher, onClose, onSaved }: { teacher: SiteTeacher | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(teacher?.name ?? "");
  const [subject, setSubject] = useState(teacher?.subject ?? "");
  const [experience, setExperience] = useState(teacher?.experience ?? "");
  const [tag, setTag] = useState(teacher?.tag ?? "");
  const [imageUrl, setImageUrl] = useState(teacher?.imageUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const input = { name: name.trim(), subject: subject.trim(), experience: experience.trim(), tag: tag.trim(), imageUrl };
    try {
      if (teacher) await updateSiteTeacher(teacher.id, input);
      else await createSiteTeacher(input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={teacher ? "O‘qituvchini tahrirlash" : "Yangi o‘qituvchi"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">{teacher ? "O‘qituvchini tahrirlash" : "Yangi o‘qituvchi"}</h3>
          <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
        </div>
        <ErrorNote message={error} />
        <FileUpload kind="image" label="Rasm" value={imageUrl} onChange={setImageUrl} />
        <label className="block text-sm font-semibold text-gray-700">F.I.Sh.
          <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Fani
          <input maxLength={160} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ingliz tili · IELTS / CEFR" className={`mt-1.5 ${inputClass}`} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-700">Tajriba
            <input maxLength={40} value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="8 yil" className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-sm font-semibold text-gray-700">Yutuq / sertifikat
            <input maxLength={120} value={tag} onChange={(e) => setTag(e.target.value)} placeholder="IELTS 8.5" className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
          {saving ? "Saqlanmoqda…" : "Saqlash"}
        </button>
      </form>
    </div>
  );
}

const CONTACT_FIELDS: { key: keyof SiteInfo; label: string; placeholder: string }[] = [
  { key: "phone", label: "Telefon", placeholder: "+998 95 223 00 65" },
  { key: "address", label: "Manzil", placeholder: "Xorazm viloyati" },
  { key: "mapLink", label: "Xarita havolasi", placeholder: "https://www.google.com/maps/..." },
  { key: "instagram", label: "Instagram", placeholder: "https://www.instagram.com/..." },
  { key: "telegram", label: "Telegram", placeholder: "https://t.me/..." },
];

function ContactCard() {
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    getSiteInfo()
      .then((info) => setValues(Object.fromEntries(Object.entries(info).map(([key, value]) => [key, value ?? ""]))))
      .catch(() => setError("Ma’lumotni yuklab bo‘lmadi."))
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await updateSiteInfo(values);
      setMessage("Saqlandi. Bo‘sh qoldirilgan maydon uchun saytdagi standart qiymat ishlatiladi.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 max-w-2xl space-y-4 rounded-2xl border border-gray-200 bg-white p-6">
      <h3 className="text-sm font-bold uppercase tracking-wide text-gray-500">Aloqa ma’lumotlari va logotip</h3>
      <ErrorNote message={error} />
      {!loading && (
        <FileUpload kind="image" label="Sayt logotipi (bo‘sh bo‘lsa, standart logotip)" value={values.logoUrl ?? ""} onChange={(url) => setValues((current) => ({ ...current, logoUrl: url }))} aspect="aspect-square" />
      )}
      {message && <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-700">{message}</p>}
      {loading ? (
        <LoaderCircle className="animate-spin text-gray-400" />
      ) : (
        CONTACT_FIELDS.map((field) => (
          <label key={field.key} className="block text-sm font-semibold text-gray-700">{field.label}
            <input
              value={values[field.key] ?? ""}
              onChange={(e) => setValues((current) => ({ ...current, [field.key]: e.target.value }))}
              placeholder={field.placeholder}
              className={`mt-1.5 ${inputClass}`}
            />
          </label>
        ))
      )}
      <button type="submit" disabled={saving || loading} className="rounded-xl bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
        {saving ? "Saqlanmoqda…" : "Saqlash"}
      </button>
    </form>
  );
}

function GalleryCard() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [photo, setPhoto] = useState("");
  const [caption, setCaption] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getGallery().then(setItems).catch(() => setError("Galereyani yuklab bo‘lmadi."));
  }, []);
  useEffect(() => load(), [load]);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!photo) return;
    setBusy(true);
    setError("");
    try {
      await addGalleryItem({ imageUrl: photo, caption: caption.trim() });
      setPhoto("");
      setCaption("");
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Qo‘shib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(item: GalleryItem) {
    if (!window.confirm("Rasm galereyadan o‘chirilsinmi?")) return;
    try {
      await deleteGalleryItem(item.id);
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O‘chirib bo‘lmadi.");
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-gray-200 bg-white p-6">
      <h3 className="text-sm font-bold uppercase tracking-wide text-gray-500">Galereya (saytda “Galereya” bo‘limi)</h3>
      <ErrorNote message={error} />
      <form onSubmit={add} className="mt-4 flex flex-wrap items-end gap-4">
        <FileUpload kind="image" label="Yangi rasm" value={photo} onChange={setPhoto} aspect="aspect-[4/3]" />
        <label className="block text-sm font-semibold text-gray-700">Izoh (ixtiyoriy)
          <input maxLength={160} value={caption} onChange={(e) => setCaption(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <button type="submit" disabled={!photo || busy} className="rounded-xl bg-green-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">Galereyaga qo‘shish</button>
      </form>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((item) => (
          <figure key={item.id} className="relative overflow-hidden rounded-xl border border-gray-200">
            <img src={assetUrl(item.imageUrl)} alt={item.caption} loading="lazy" className="aspect-[4/3] w-full object-cover" />
            {item.caption && <figcaption className="px-3 py-2 text-xs text-gray-600">{item.caption}</figcaption>}
            <button type="button" onClick={() => void remove(item)} aria-label="Rasmni o‘chirish" className="absolute right-2 top-2 rounded-lg bg-white/90 p-1.5 text-red-600 shadow hover:bg-white"><Trash2 size={14} /></button>
          </figure>
        ))}
        {items.length === 0 && <p className="col-span-full text-sm text-gray-500">Hozircha rasm yo‘q.</p>}
      </div>
    </section>
  );
}
