import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Pencil, Trash2, X } from "lucide-react";
import {
  createSchedule,
  deleteSchedule,
  getAdminCourses,
  getAdminSchedules,
  updateSchedule,
  type Course,
  type Schedule,
} from "../services/api";

export const DAYS = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];

const emptyForm = { courseId: "", dayOfWeek: "1", startTime: "09:00", endTime: "10:30", room: "" };
const field =
  "w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

export default function SchedulePage() {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [s, c] = await Promise.all([getAdminSchedules(), getAdminCourses()]);
      setSchedules(s);
      setCourses(c);
      setForm((f) => (f.courseId || c.length === 0 ? f : { ...f, courseId: String(c[0].id) }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Jadvalni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (key: keyof typeof emptyForm) => (value: string) => setForm((f) => ({ ...f, [key]: value }));

  function resetForm() {
    setEditingId(null);
    setForm({ ...emptyForm, courseId: courses[0] ? String(courses[0].id) : "" });
  }

  function startEdit(item: Schedule) {
    setEditingId(item.id);
    setForm({
      courseId: String(item.courseId),
      dayOfWeek: String(item.dayOfWeek),
      startTime: item.startTime,
      endTime: item.endTime,
      room: item.room ?? "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (form.endTime <= form.startTime) {
      setError("Tugash vaqti boshlanish vaqtidan keyin bo‘lishi kerak.");
      return;
    }
    setSaving(true);
    setError("");
    const payload = {
      courseId: Number(form.courseId),
      dayOfWeek: Number(form.dayOfWeek),
      startTime: form.startTime,
      endTime: form.endTime,
      room: form.room.trim(),
    };
    try {
      if (editingId) await updateSchedule(editingId, payload);
      else await createSchedule(payload);
      resetForm();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item: Schedule) {
    if (!window.confirm(`“${item.courseTitle}” (${DAYS[item.dayOfWeek - 1]}, ${item.startTime}) o‘chirilsinmi?`)) return;
    setError("");
    try {
      await deleteSchedule(item.id);
      setSchedules((list) => list.filter((x) => x.id !== item.id));
      if (editingId === item.id) resetForm();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O‘chirib bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><CalendarDays size={24} /></span>
        <div><h2>Dars jadvali</h2><p>Qo‘shilgan darslar saytdagi “Dars jadvali” bo‘limida ko‘rinadi.</p></div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <form onSubmit={handleSubmit} className="mb-6 rounded-2xl border border-gray-200 bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-bold">{editingId ? "Darsni tahrirlash" : "Yangi dars qo‘shish"}</h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
              <X size={15} /> Bekor qilish
            </button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-sm font-semibold lg:col-span-2">Kurs
            <select required value={form.courseId} onChange={(e) => set("courseId")(e.target.value)} className={`${field} mt-1.5`}>
              {courses.length === 0 && <option value="">Avval kurs qo‘shing</option>}
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}{c.isActive ? "" : " (nofaol)"}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Hafta kuni
            <select value={form.dayOfWeek} onChange={(e) => set("dayOfWeek")(e.target.value)} className={`${field} mt-1.5`}>
              {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">Boshlanishi
            <input type="time" required value={form.startTime} onChange={(e) => set("startTime")(e.target.value)} className={`${field} mt-1.5`} />
          </label>
          <label className="text-sm font-semibold">Tugashi
            <input type="time" required value={form.endTime} onChange={(e) => set("endTime")(e.target.value)} className={`${field} mt-1.5`} />
          </label>
          <label className="text-sm font-semibold sm:col-span-2 lg:col-span-4">Xona (ixtiyoriy)
            <input type="text" maxLength={100} value={form.room} onChange={(e) => set("room")(e.target.value)} placeholder="Masalan: 3-xona" className={`${field} mt-1.5`} />
          </label>
          <div className="flex items-end">
            <button type="submit" disabled={saving || courses.length === 0} className="w-full rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
              {saving ? "Saqlanmoqda…" : editingId ? "Saqlash" : "Qo‘shish"}
            </button>
          </div>
        </div>
      </form>

      {loading ? (
        <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
      ) : schedules.length === 0 ? (
        <div className="admin-empty"><CalendarDays size={35} /><h3>Jadval hozircha bo‘sh</h3><p>Yuqoridagi forma orqali birinchi darsni qo‘shing.</p></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DAYS.map((day, index) => {
            const items = schedules.filter((s) => s.dayOfWeek === index + 1);
            if (items.length === 0) return null;
            return (
              <section key={day} className="rounded-2xl border border-gray-200 bg-white p-5">
                <h3 className="mb-3 font-bold text-green-700">{day}</h3>
                <ul className="divide-y divide-gray-100">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{item.courseTitle}</p>
                        <p className="text-sm text-gray-500">{item.startTime}–{item.endTime}{item.room ? ` · ${item.room}` : ""}</p>
                      </div>
                      <button type="button" aria-label="Tahrirlash" onClick={() => startEdit(item)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><Pencil size={16} /></button>
                      <button type="button" aria-label="O‘chirish" onClick={() => void handleDelete(item)} className="rounded-lg p-2 text-red-500 hover:bg-red-50"><Trash2 size={16} /></button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
