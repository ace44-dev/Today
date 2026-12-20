import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import { reloadCourseCatalog } from "../qabul/courses";
import {
  createCatalogCourse, deleteCatalogCourse, getCourseCatalog, GROUP_TITLES, updateCatalogCourse,
  type CatalogCourse, type CourseGroupKey,
} from "../services/courseCatalogApi";
import { getExamSubjects } from "../services/academicApi";
import { inputClass, money, primaryButton, secondaryButton } from "./ui";

const GROUPS = Object.keys(GROUP_TITLES) as CourseGroupKey[];

/**
 * Qabul anketasida tanlanadigan kurslar: superadmin qöşadi, faolsizlantiradi, öçiradi va oylik narxini belgilaydi.
 * Boshqa rollar (menejer, buxgalter) faqat körıb turadi: narx suhbatda shu yerdan taklif qilinadi.
 */
export default function CourseCatalogSection({ canEdit }: { canEdit: boolean }) {
  const [rows, setRows] = useState<CatalogCourse[] | null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [price, setPrice] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState({ duration: "", examSubjects: "", skillsExam: false });
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ name: "", groupKey: "other" as CourseGroupKey, duration: "", examSubjects: "", skillsExam: false, monthlyPrice: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const list = await getCourseCatalog();
      setRows(list);
      setPrice(Object.fromEntries(list.map((course) => [course.id, course.monthlyPrice ? String(course.monthlyPrice) : ""])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kurslarni yuklab bölmadi.");
    }
  }, []);

  useEffect(() => {
    void load();
    if (canEdit) getExamSubjects().then((list) => setSubjects(list.map((item) => item.subject))).catch(() => undefined);
  }, [load, canEdit]);

  async function run(action: () => Promise<unknown>, done?: () => void) {
    setBusy(true);
    setError("");
    try {
      await action();
      reloadCourseCatalog();
      done?.();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Amal bajarilmadi.");
    } finally {
      setBusy(false);
    }
  }

  const parseSubjects = (text: string) => text.split(",").map((item) => item.trim()).filter(Boolean);
  const grouped = useMemo(() => GROUPS.map((key) => ({ key, items: (rows ?? []).filter((course) => course.groupKey === key) })).filter((group) => group.items.length > 0), [rows]);
  const dirty = (course: CatalogCourse) => Number(price[course.id] || 0) !== course.monthlyPrice;

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(
      () => createCatalogCourse({
        name: form.name.trim(), groupKey: form.groupKey, duration: form.duration.trim(),
        examSubjects: parseSubjects(form.examSubjects), skillsExam: form.skillsExam, monthlyPrice: form.monthlyPrice ? Number(form.monthlyPrice) : undefined,
      }),
      () => { setForm({ name: "", groupKey: "other", duration: "", examSubjects: "", skillsExam: false, monthlyPrice: "" }); setAdding(false); },
    );
  }

  return (
    <section className="max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-gray-900"><BookOpen className="h-4 w-4" /> Kurslar va narxlar</h3>
          <p className="mt-1 text-sm text-gray-500">Qabul anketasida tanlanadigan kurslar. Oylik narx (söm) suhbatda öquvçi kursiga qarab taklif qilinadi.</p>
        </div>
        {canEdit && <button type="button" className={`${secondaryButton} shrink-0 whitespace-nowrap`} onClick={() => setAdding((value) => !value)}><Plus className="h-4 w-4" /> Kurs qöşiş</button>}
      </div>
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}

      {canEdit && adding && (
        <form onSubmit={submit} className="mt-4 grid gap-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3 sm:grid-cols-2">
          <input className={inputClass} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Kurs nomi" maxLength={150} required aria-label="Kurs nomi" />
          <select className={inputClass} value={form.groupKey} onChange={(event) => setForm({ ...form, groupKey: event.target.value as CourseGroupKey })} aria-label="Yönalış">
            {GROUPS.map((key) => <option key={key} value={key}>{GROUP_TITLES[key]}</option>)}
          </select>
          <input className={inputClass} value={form.duration} onChange={(event) => setForm({ ...form, duration: event.target.value })} placeholder="Davomiyligi (masalan, 4 oy)" maxLength={40} aria-label="Davomiyligi" />
          <MoneyInput value={form.monthlyPrice} onChange={(event) => setForm({ ...form, monthlyPrice: event.target.value })} placeholder="Oylik narx (söm)" className={inputClass} aria-label="Oylik narx" />
          <input className={`${inputClass} sm:col-span-2`} value={form.examSubjects} onChange={(event) => setForm({ ...form, examSubjects: event.target.value })} list="catalog-subjects" placeholder="Imtihon fanlari (vergul bilan; bölmasa — testsiz)" aria-label="Imtihon fanlari" />
          <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-2">
            <input type="checkbox" checked={form.skillsExam} onChange={(event) => setForm({ ...form, skillsExam: event.target.checked })} /> Listening, Reading, Writing testi beriladi (CEFR/IELTS kabi)
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" className={primaryButton} disabled={busy || form.name.trim().length < 2}>Qöşiş</button>
            <button type="button" className={secondaryButton} onClick={() => setAdding(false)}>Bekor</button>
          </div>
        </form>
      )}
      <datalist id="catalog-subjects">{subjects.map((name) => <option key={name} value={name} />)}</datalist>

      {!rows ? (
        !error && <p className="mt-4 text-sm text-gray-500">Yuklanmoqda…</p>
      ) : (
        <div className="mt-4 space-y-4">
          {grouped.map((group) => (
            <div key={group.key}>
              <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-gray-500">{GROUP_TITLES[group.key]}</h4>
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                {group.items.map((course) => (
                  <li key={course.id} className="px-4 py-2.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <span className={`block truncate text-sm font-medium ${course.isActive ? "text-gray-900" : "text-gray-400 line-through"}`}>{course.name}</span>
                        <span className="block truncate text-xs text-gray-500">
                          {course.duration || "Davomiyligi yöq"} · {course.examSubjects.length ? course.examSubjects.join(", ") : "testsiz"}{course.skillsExam ? " · skill testi" : ""} · {course.studentCount} ta anketa
                        </span>
                      </div>
                      {canEdit ? (
                        <>
                          <MoneyInput value={price[course.id] ?? ""} onChange={(event) => setPrice((current) => ({ ...current, [course.id]: event.target.value }))} placeholder="0" className={`${inputClass} w-36 text-right`} aria-label={`${course.name} narxi`} />
                          {dirty(course) && <button type="button" className={primaryButton} disabled={busy} onClick={() => void run(() => updateCatalogCourse(course.id, { monthlyPrice: Number(price[course.id] || 0) }))}>Saqlaş</button>}
                          <button type="button" className={secondaryButton} aria-label={`${course.name} ni tahrirlaş`} onClick={() => { setEditing(editing === course.id ? null : course.id); setDraft({ duration: course.duration, examSubjects: course.examSubjects.join(", "), skillsExam: course.skillsExam }); }}><Pencil className="h-4 w-4" /></button>
                          <button type="button" className={secondaryButton} disabled={busy} onClick={() => void run(() => updateCatalogCourse(course.id, { isActive: !course.isActive }))}>{course.isActive ? "Faolsizlantiriş" : "Faollaştiriş"}</button>
                          <button type="button" className={secondaryButton} disabled={busy || course.studentCount > 0} title={course.studentCount > 0 ? "Anketalarda tanlangan: faolsizlantiring" : "Öçiriş"} aria-label={`${course.name} ni öçiriş`} onClick={() => { if (window.confirm(`“${course.name}” kursi öçirilsinmi?`)) void run(() => deleteCatalogCourse(course.id)); }}><Trash2 className="h-4 w-4" /></button>
                        </>
                      ) : (
                        <span className="text-sm tabular-nums text-gray-700">{course.monthlyPrice > 0 ? money(course.monthlyPrice) : "—"}</span>
                      )}
                    </div>
                    {canEdit && editing === course.id && (
                      <form className="mt-3 grid gap-2 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); void run(() => updateCatalogCourse(course.id, { duration: draft.duration, examSubjects: parseSubjects(draft.examSubjects), skillsExam: draft.skillsExam }), () => setEditing(null)); }}>
                        <input className={inputClass} value={draft.duration} onChange={(event) => setDraft({ ...draft, duration: event.target.value })} placeholder="Davomiyligi" maxLength={40} aria-label="Davomiyligi" />
                        <input className={inputClass} value={draft.examSubjects} onChange={(event) => setDraft({ ...draft, examSubjects: event.target.value })} list="catalog-subjects" placeholder="Imtihon fanlari (vergul bilan)" aria-label="Imtihon fanlari" />
                        <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-2"><input type="checkbox" checked={draft.skillsExam} onChange={(event) => setDraft({ ...draft, skillsExam: event.target.checked })} /> Listening, Reading, Writing testi beriladi</label>
                        <div className="flex gap-2 sm:col-span-2"><button type="submit" className={primaryButton} disabled={busy}>Saqlaş</button><button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Bekor</button></div>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {!canEdit && <p className="text-xs text-gray-500">Kurs va narxni faqat superadmin özgartiradi.</p>}
        </div>
      )}
    </section>
  );
}
