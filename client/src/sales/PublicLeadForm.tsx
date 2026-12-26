import { useState, type FormEvent } from "react";
import { ArrowRight, BookOpen, CalendarDays, CheckCircle2, Phone, Plus, UserRound, X } from "lucide-react";
import PhoneInput from "../components/PhoneInput";
import { submitLead, type ChildInput } from "../services/salesApi";
import DayInput from "../components/DayInput";

const fieldIcon = "pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-moss";
const inputClass =
  "w-full rounded-2xl border border-line bg-white py-3.5 pl-11 pr-4 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-moss focus:ring-4 focus:ring-moss/15";
const labelClass = "mb-2 block text-[11px] font-bold text-forest/70";

function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith("998")) return `+${digits}`;
  return null;
}

const emptyChild = (course: string): ChildInput => ({ firstName: "", lastName: "", birthDate: "", course });
const today = () => new Date().toISOString().slice(0, 10);

/**
 * Kursga yozilish formasi (saytda va reklama havolasida). Har farzand alohida yoziladi:
 * egizak yoki aka-uka bo'lsa "Yana farzand qo'shish" bilan qo'shiladi, telefon bitta.
 */
export default function PublicLeadForm({ courses, campaign, partner, defaultCourse }: { courses: string[]; campaign?: string; partner?: string; defaultCourse?: string }) {
  const firstCourse = defaultCourse && courses.includes(defaultCourse) ? defaultCourse : courses[0] ?? "";
  const [children, setChildren] = useState<ChildInput[]>([emptyChild(firstCourse)]);
  const [phone, setPhone] = useState("");
  const [parentName, setParentName] = useState("");
  const [extraPhone, setExtraPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(0);
  const [prevDefault, setPrevDefault] = useState(firstCourse);
  if (firstCourse !== prevDefault) {
    setPrevDefault(firstCourse);
    setChildren((list) => list.map((child, i) => (i === 0 ? { ...child, course: firstCourse } : child)));
  }

  const update = (index: number, patch: Partial<ChildInput>) => setChildren((list) => list.map((child, i) => (i === index ? { ...child, ...patch } : child)));

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const normalized = normalizePhone(phone);
    if (!normalized) { setError("Telefon raqamini töğri kiriting, masalan: +998 90 123 45 67"); return; }
    const extra = extraPhone.trim() ? normalizePhone(extraPhone) : "";
    if (extraPhone.trim() && !extra) { setError("Qöşimça telefon raqamini töğri kiriting"); return; }
    setSubmitting(true);
    setError("");
    try {
      const result = await submitLead({
        phone: normalized, extraPhone: extra || undefined, parentName: parentName.trim() || undefined, campaign, partner,
        children: children.map((child) => ({ ...child, firstName: child.firstName.trim(), lastName: child.lastName.trim() })),
      });
      setSent(result.count);
      setChildren([emptyChild(firstCourse)]);
      setPhone("");
      setExtraPhone("");
      setParentName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ariza yuborilmadi. Qayta urinib köring.");
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="py-12 text-center" role="status">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-moss text-cream"><CheckCircle2 size={30} /></div>
        <h3 className="mt-6 font-display text-2xl font-bold">Arizangiz yuborildi</h3>
        <p className="mx-auto mt-3 max-w-xs text-sm leading-7 text-ink/55">
          {sent > 1 ? `${sent} ta farzand uçun ariza qabul qilindi.` : "Ariza qabul qilindi."} Markaz xodimi siz bilan telefon orqali boğlanadi.
        </p>
        <button type="button" onClick={() => setSent(0)} className="mt-8 inline-flex items-center gap-2 rounded-full border border-line px-6 py-3 text-xs font-bold transition hover:border-moss hover:text-forest">
          Yana ariza yuboriş <ArrowRight size={14} />
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {children.map((child, index) => (
        <fieldset key={index} className={index > 0 ? "space-y-4 rounded-2xl border border-line p-4" : "space-y-4"}>
          {children.length > 1 && (
            <legend className="flex w-full items-center justify-between px-1 text-xs font-bold text-forest">
              <span>{index + 1}-farzand</span>
              <button type="button" onClick={() => setChildren((list) => list.filter((_, i) => i !== index))} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-ink/50 hover:bg-red-50 hover:text-red-700" aria-label={`${index + 1}-farzandni olib taşlaş`}>
                <X size={14} /> Olib taşlaş
              </button>
            </legend>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`lead-first-${index}`} className={labelClass}>Öquvçining ismi <span className="text-red-500">*</span></label>
              <div className="relative">
                <UserRound size={17} className={fieldIcon} />
                <input id={`lead-first-${index}`} required minLength={2} maxLength={80} value={child.firstName} onChange={(e) => update(index, { firstName: e.target.value })} placeholder="Masalan: Hasan" className={inputClass} />
              </div>
            </div>
            <div>
              <label htmlFor={`lead-last-${index}`} className={labelClass}>Familiyasi <span className="text-red-500">*</span></label>
              <div className="relative">
                <UserRound size={17} className={fieldIcon} />
                <input id={`lead-last-${index}`} required minLength={2} maxLength={80} value={child.lastName} onChange={(e) => update(index, { lastName: e.target.value })} placeholder="Masalan: Karimov" className={inputClass} />
              </div>
            </div>
            <div>
              <label htmlFor={`lead-birth-${index}`} className={labelClass}>Tuğilgan sanasi <span className="text-red-500">*</span> <span className="font-normal text-ink/40">(kun.oy.yil)</span></label>
              <div className="relative">
                <CalendarDays size={17} className={fieldIcon} />
                <DayInput id={`lead-birth-${index}`} required min="1940-01-01" max={today()} value={child.birthDate} onChange={(iso) => update(index, { birthDate: iso })} className={inputClass} />
              </div>
            </div>
            <div>
              <label htmlFor={`lead-course-${index}`} className={labelClass}>Qaysi kursda öqimoqçi <span className="font-normal text-ink/40">(ixtiyoriy)</span></label>
              <div className="relative">
                <BookOpen size={17} className={fieldIcon} />
                <select id={`lead-course-${index}`} value={child.course} onChange={(e) => update(index, { course: e.target.value })} className={`${inputClass} cursor-pointer appearance-none pr-10`}>
                  {courses.map((title) => <option key={title} value={title}>{title}</option>)}
                </select>
              </div>
            </div>
          </div>
        </fieldset>
      ))}

      {children.length < 5 && (
        <button type="button" onClick={() => setChildren((list) => [...list, emptyChild(list[list.length - 1]?.course ?? firstCourse)])} className="inline-flex items-center gap-2 rounded-full border border-dashed border-moss/50 px-4 py-2 text-xs font-bold text-forest hover:bg-moss/5">
          <Plus size={15} /> Yana farzand qöşiş (egizak, aka-uka)
        </button>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="lead-phone" className={labelClass}>Telefon raqami <span className="text-red-500">*</span></label>
          <div className="relative">
            <Phone size={17} className={fieldIcon} />
            <PhoneInput id="lead-phone" required value={phone} onChange={setPhone} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="lead-extra-phone" className={labelClass}>Yana boşqa nomeringiz bormi? <span className="font-normal text-ink/40">(ixtiyoriy)</span></label>
          <div className="relative">
            <Phone size={17} className={fieldIcon} />
            <PhoneInput id="lead-extra-phone" value={extraPhone} onChange={setExtraPhone} className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="lead-parent" className={labelClass}>Ota-onaning ismi <span className="font-normal text-ink/40">(ixtiyoriy)</span></label>
          <div className="relative">
            <UserRound size={17} className={fieldIcon} />
            <input id="lead-parent" maxLength={120} value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Qöng‘iroq qilganda kimni söraymiz" className={inputClass} />
          </div>
        </div>
      </div>

      <button type="submit" disabled={submitting} className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-moss py-4 text-sm font-bold text-cream transition-colors hover:bg-forest disabled:cursor-not-allowed disabled:opacity-60">
        {submitting ? "Yuborilmoqda…" : "Ariza yuboriş"}
        <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
      </button>
      <p className="text-center text-[11px] leading-5 text-ink/40">Ma’lumotlaringiz faqat siz bilan boğlaniş uçun işlatiladi.</p>
    </form>
  );
}
