import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { getVisitPrefill } from "../services/salesApi";
import {
  ArrowLeft, ArrowRight, Check, ChevronDown, CircleAlert, CircleCheck, Info, Loader2, Plus, UserPlus, X,
} from "lucide-react";
import { EMPTY_FORM, STUDENT_GRADE, type StudentForm } from "../qabul/student";
import { LEVEL_LABEL, LEVEL_STYLE, formCompleteness, requiredMissing, type Completeness } from "../qabul/completeness";
import { useCourseCatalog } from "../qabul/courses";
import type { CourseGroupKey } from "../services/courseCatalogApi";
import { FACULTIES, UNIVERSITIES } from "../qabul/universities";
import { findIntakeDuplicates, getIntakeForm, submitStudentIntake, updateStudentIntake } from "../services/api";
import { TIME_SLOTS } from "../qabul/flowTypes";
import PhoneInput from "../components/PhoneInput";
import { formatUzPhone, isValidUzPhone } from "../lib/phone";
import { KHOREZM_DISTRICTS, mahallasOf } from "./khorezmAddress";
import { loadStreets, streetsIn, type StreetMap } from "./khorezmStreets";
import ComboField from "./ComboField";
import CompletenessBadge from "./CompletenessBadge";
import { inputClass, primaryButton, secondaryButton } from "./ui";
import DayInput from "../components/DayInput";
import { dmy } from "../services/dates";

const SOURCES = ["Telegram", "Instagram", "Televidenie", "Döstimdan"];
const GRADE_OPTIONS = [
  ...Array.from({ length: 11 }, (_, index) => `${index + 1}-sinf`),
  "Maktabni tamomlagan", STUDENT_GRADE,
];
type Stage = "review" | "saved";

const NEW_FORM: StudentForm = { ...EMPTY_FORM, medium: "Özbek" };
const hasValue = (value: unknown) => (Array.isArray(value) ? value.length > 0 : Boolean(String(value ?? "").trim()));
/** Ixcham tugma: kurslar va dars vaqtlari uchun. */
const cchip = (active: boolean) =>
  `inline-flex min-h-8 items-center gap-1 rounded-[9px] border px-2.5 text-[13px] font-semibold transition ${
    active ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 bg-white text-gray-700 hover:border-green-500"
  }`;
const chip = (active: boolean) =>
  `inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-semibold transition ${
    active ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 bg-white text-gray-700 hover:border-green-500"
  }`;

export default function AdmissionsPage({ onExit, editId }: { onExit?: () => void; editId?: string } = {}) {
  const [stage, setStage] = useState<Stage>("review");
  /** Ko'chalar ro'yxati (katta fayl) birinchi ochilganda alohida yuklanadi. */
  const [streets, setStreets] = useState<StreetMap | null>(null);
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState<Array<{ id: string; fullName: string; createdAt: string }>>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState<StudentForm>(NEW_FORM);
  /** O'quvchiga qulay dars vaqtlari. */
  const [slots, setSlots] = useState<string[]>([]);
  const [hasPhone, setHasPhone] = useState<boolean | null>(null);
  const [bringsPhone, setBringsPhone] = useState<boolean | null>(null);
  /** Saqlangan anketaning to'liqligi (server hisoblagan). */
  const [saved, setSaved] = useState<Completeness | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(Boolean(editId));
  /** Sotuvdan kelgan mijoz: `?lead=ID` bilan ochiladi, ma'lumotlari oldindan to'ldiriladi va anketa shu lead bilan bog'lanadi. */
  const [searchParams] = useSearchParams();
  const leadParam = Number(searchParams.get("lead"));
  const leadId = !editId && Number.isInteger(leadParam) && leadParam > 0 ? leadParam : undefined;
  useEffect(() => {
    if (!leadId) return;
    let alive = true;
    getVisitPrefill(leadId)
      .then(lead => {
        if (!alive) return;
        setForm(current => ({
          ...current,
          full_name: current.full_name || lead.fullName,
          phone1: current.phone1 || formatUzPhone(lead.phone),
          birth_date: current.birth_date || lead.birthDate || "",
        }));
      })
      .catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : "Mijoz ma’lumotini yuklab bölmadi."); });
    return () => { alive = false; };
  }, [leadId]);

  // Chala anketani tahrirlash: saqlangan ma'lumot formaga yuklanadi.
  useEffect(() => {
    if (!editId) return;
    let alive = true;
    getIntakeForm(editId)
      .then(({ form: stored }) => {
        if (!alive) return;
        const { preferred_times: times, has_phone: storedHas, brings_phone: storedBrings, ...fields } = stored;
        setForm({ ...NEW_FORM, ...fields });
        setSlots(times ?? []);
        setHasPhone(storedHas ?? null);
        setBringsPhone(storedBrings ?? null);
      })
      .catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : "Anketani yuklab bölmadi."); })
      .finally(() => { if (alive) setLoadingEdit(false); });
    return () => { alive = false; };
  }, [editId]);

  const isStudent = form.grade === STUDENT_GRADE;
  const mahallaOptions = mahallasOf(form.district);
  const streetOptions = streetsIn(streets, form.district, form.mahalla);
  /** Ro'yxatda bo'lmagan, qo'lda yozilgan qiymat haqida kichik eslatma. */
  const manualHint = (value: string, options: string[]) => (value.trim() && options.length > 0 && !options.includes(value) ? "Röyxatda yöq, qölda yozildi." : undefined);

  const completeness = formCompleteness(form);
  const formatErrors = getFormatErrors(form);
  const required = requiredMissing(form);
  const canSave = required.length === 0 && formatErrors.length === 0;

  useEffect(() => {
    let alive = true;
    loadStreets().then(map => { if (alive) setStreets(map); }).catch(() => { /* ro'yxat yuklanmasa, ko'cha qo'lda yoziladi */ });
    return () => { alive = false; };
  }, []);

  // Shu telefon bilan oldin ro'yxatga olingan o'quvchi bo'lsa — ogohlantirish (saqlashni to'smaydi).
  useEffect(() => {
    if (stage !== "review" || !isValidUzPhone(form.phone1)) { setDuplicates([]); return; }
    let alive = true;
    const timer = window.setTimeout(() => {
      findIntakeDuplicates(form.phone1).then(result => { if (alive) setDuplicates(result.matches); }).catch(() => { if (alive) setDuplicates([]); });
    }, 400);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [stage, form.phone1]);

  function updateField<K extends keyof StudentForm>(key: K, value: StudentForm[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  function updatePhone(key: "phone1" | "father_phone" | "mother_phone", value: string) {
    updateField(key, formatUzPhone(value));
  }

  /** Sinf o'zgarganda talaba/maktab o'rtasida o'qish joyi va fakultet aralashib qolmasin. */
  function changeGrade(grade: string) {
    setForm(current => {
      const switched = (current.grade === STUDENT_GRADE) !== (grade === STUDENT_GRADE);
      return { ...current, grade, school: switched ? "" : current.school, faculty: grade === STUDENT_GRADE && !switched ? current.faculty : "" };
    });
  }

  function toggleCourse(course: string) {
    setForm(current => ({
      ...current,
      courses: current.courses.includes(course) ? current.courses.filter(item => item !== course) : [...current.courses, course],
    }));
  }

  async function saveStudent() {
    setSaving(true);
    setError("");
    try {
      const keep = (list: string[]) => list.filter(phone => phone.trim());
      const payload = {
        ...form,
        extra_phones: keep(form.extra_phones),
        father_extra_phones: keep(form.father_extra_phones),
        mother_extra_phones: keep(form.mother_extra_phones),
        faculty: isStudent ? form.faculty : "",
        preferred_times: slots,
        has_phone: hasPhone,
        brings_phone: hasPhone === false ? false : bringsPhone,
        ...(leadId ? { lead_id: leadId } : {}),
      };
      const result = editId ? await updateStudentIntake(editId, payload) : await submitStudentIntake(payload);
      setSaved(result.completeness ?? completeness);
      setStage("saved");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(cause instanceof Error && cause.message
        ? cause.message
        : "Ma’lumotni saqlab bölmadi. Bazaga ulanişni tekşirib, qayta urinib köring.");
    } finally {
      setSaving(false);
    }
  }

  function startOver() {
    setForm(NEW_FORM);
    setDuplicates([]);
    setSlots([]);
    setHasPhone(null);
    setBringsPhone(null);
    setError("");
    setSaved(null);
    setStage("review");
  }

  /** To'ldirilmagan maydon: sariq ramka. */
  const todo = (key: keyof StudentForm, extra = "") =>
    `${inputClass} ${extra} ${!hasValue(form[key]) ? "!border-amber-300 !bg-amber-50/40" : ""}`;

  const steps: Array<{ id: Stage; label: string }> = [
    { id: "review", label: "Anketa" },
    { id: "saved", label: "Imtihon navbati" },
  ];
  const stepIndex = steps.findIndex(step => step.id === stage);
  const levelStyle = LEVEL_STYLE[completeness.level];

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><UserPlus size={24} /></span>
        <div>
          <h2>{editId ? "Anketani töldiriş" : "Yangi öquvçi qabuli"}</h2>
          <p>{loadingEdit ? "Saqlangan ma’lumot yuklanmoqda…" : editId ? "Yetişmayotgan maydonlarni töldiring. Tahrirlaş uçun KPI yozilmaydi." : "Anketani töldiring va öquvçini imtihon navbatiga qöşing."}</p>
        </div>
        <ol className="ml-auto hidden items-center gap-2 md:flex" aria-label="Qabul bosqiçlari">
          {steps.map((step, index) => (
            <li key={step.id} aria-current={index === stepIndex ? "step" : undefined} className="flex items-center gap-2">
              <span className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${index === stepIndex ? "bg-gray-900 text-white" : index < stepIndex ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                <span className="grid h-4 w-4 place-items-center text-[11px]">{index < stepIndex ? <Check size={13} /> : index + 1}</span>{step.label}
              </span>
              {index < steps.length - 1 && <span className="h-px w-5 bg-gray-300" aria-hidden />}
            </li>
          ))}
        </ol>
      </div>

      {stage === "review" && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-5">
            <SectionCard number="1" title="Asosiy ma’lumotlar" note="Öquvçining şaxsiy ma’lumotlari">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field required label="Familiya, ism, şarifi" className="sm:col-span-2">
                  <input value={form.full_name} onChange={event => updateField("full_name", event.target.value)} placeholder="Masalan, Aliyev Ali Anvar öğli" autoComplete="name" className={todo("full_name")} />
                </Field>
                <Field
                  label="Telefon raqamlar"
                  className="sm:col-span-2"
                  warning={duplicates.length ? `Bu raqam bilan ${duplicates.map(item => `${item.fullName} (${dmy(new Date(item.createdAt))})`).join(", ")} oldin röyxatga olingan. Takroriy emasligini tekşiring.` : undefined}
                  group
                >
                  <PhoneList
                    mainLabel="Asosiy telefon"
                    main={form.phone1}
                    extras={form.extra_phones}
                    mainClass={todo("phone1")}
                    onMain={value => updatePhone("phone1", value)}
                    onExtras={list => updateField("extra_phones", list)}
                  />
                </Field>
                <Field required label="Tuğilgan sana (kun.oy.yil)">
                  <DayInput min="1940-01-01" value={form.birth_date} onChange={iso => updateField("birth_date", iso)} className={todo("birth_date")} />
                </Field>
                <Field required label="Sinf">
                  <select value={form.grade} onChange={event => changeGrade(event.target.value)} className={todo("grade")}>
                    <option value="">Sinfni tanlang</option>
                    {GRADE_OPTIONS.map(grade => <option value={grade} key={grade}>{grade}</option>)}
                  </select>
                </Field>
              </div>
            </SectionCard>

            <SectionCard number="2" title="Manzil" note="Tumanni tanlang, mahalla va köçani yozib qidiring">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tuman / şahar">
                  <select
                    value={form.district}
                    onChange={event => { updateField("district", event.target.value); updateField("mahalla", ""); updateField("street", ""); }}
                    className={todo("district")}
                  >
                    <option value="">Tuman yoki şaharni tanlang</option>
                    {KHOREZM_DISTRICTS.map(district => <option value={district} key={district}>{district}</option>)}
                  </select>
                </Field>
                <Field label="Mahalla / qişloq">
                  <ComboField
                    value={form.mahalla}
                    options={mahallaOptions}
                    disabled={!form.district}
                    placeholder={form.district ? "Mahallani tanlang yoki yozing" : "Avval tumanni tanlang"}
                    className={todo("mahalla")}
                    hint={manualHint(form.mahalla, mahallaOptions)}
                    onChange={(value, fromList) => { updateField("mahalla", value); if (fromList) updateField("street", ""); }}
                  />
                </Field>
                <Field label="Köça">
                  <ComboField
                    value={form.street}
                    options={streetOptions}
                    disabled={!form.mahalla}
                    placeholder={!form.mahalla ? "Avval mahallani tanlang" : streetOptions.length ? "Köçani tanlang yoki yozing" : "Köça nomi"}
                    className={todo("street")}
                    hint={manualHint(form.street, streetOptions) ?? (form.mahalla && streetOptions.length === 0 ? "Bu mahalla uçun röyxat yöq, köça nomini yozing." : undefined)}
                    onChange={value => updateField("street", value)}
                  />
                </Field>
                <Field label="Uy raqami">
                  <input value={form.house_no} onChange={event => updateField("house_no", event.target.value)} placeholder="Uy / xonadon" className={todo("house_no")} />
                </Field>
              </div>
            </SectionCard>

            <SectionCard number="3" title="Öqiş va kurslar" note="Öqiş joyi, ta’lim tili va tanlangan kurslar">
              <div className="grid gap-4 sm:grid-cols-2">
                {isStudent ? (
                  <>
                    <Field required label="Universitet">
                      <ComboField
                        value={form.school}
                        options={UNIVERSITIES}
                        placeholder="Universitetni tanlang yoki yozing"
                        className={todo("school")}
                        hint={manualHint(form.school, UNIVERSITIES)}
                        onChange={value => updateField("school", value)}
                      />
                    </Field>
                    <Field required label="Fakultet">
                      <ComboField
                        value={form.faculty}
                        options={FACULTIES}
                        disabled={!form.school.trim()}
                        placeholder={form.school.trim() ? "Fakultetni tanlang yoki yozing" : "Avval universitetni tanlang"}
                        className={todo("faculty")}
                        hint={manualHint(form.faculty, FACULTIES)}
                        onChange={value => updateField("faculty", value)}
                      />
                    </Field>
                  </>
                ) : (
                  <Field required label="Maktab yoki öqiş joyi">
                    <input value={form.school} onChange={event => updateField("school", event.target.value)} placeholder="Masalan, 12-maktab" autoComplete="organization" className={todo("school")} />
                  </Field>
                )}
                <Field required label="Ta’lim tili" group>
                  <div className="flex flex-wrap gap-2">
                    {["Özbek", "Rus"].map(language => (
                      <button type="button" key={language} aria-pressed={form.medium === language} onClick={() => updateField("medium", language)} className={chip(form.medium === language)}>{language}</button>
                    ))}
                  </div>
                </Field>

                <div className="sm:col-span-2">
                  <p className="mb-2 flex flex-wrap items-center gap-x-2 text-[13px] font-semibold text-gray-700">
                    <span>Kurslar<span className="text-red-500" title="Majburiy" aria-hidden>*</span></span>
                    <span role="status" className="inline-flex items-center gap-1 text-xs font-medium text-blue-700"><Info size={13} /> Bir neçta kurs tanlaş mumkin</span>
                  </p>
                  <CoursePicker courses={form.courses} onToggle={toggleCourse} />
                </div>

                <Field label="Qulay dars vaqti (ixtiyoriy)" group className="sm:col-span-2">
                  <div className="flex flex-wrap gap-2">
                    {TIME_SLOTS.map(slot => {
                      const active = slots.includes(slot);
                      return (
                        <button type="button" key={slot} aria-pressed={active} onClick={() => setSlots(current => (active ? current.filter(item => item !== slot) : [...current, slot]))} className={cchip(active)}>
                          {active && <Check size={13} />}{slot}
                        </button>
                      );
                    })}
                  </div>
                </Field>

                <Field label="Şaxsiy telefoni bormi?" group>
                  <div className="flex flex-wrap gap-2">
                    {([[true, "Ha"], [false, "Yöq"]] as const).map(([value, text]) => (
                      <button type="button" key={text} aria-pressed={hasPhone === value} onClick={() => { setHasPhone(hasPhone === value ? null : value); if (value === false) setBringsPhone(null); }} className={cchip(hasPhone === value)}>
                        {hasPhone === value && <Check size={13} />}{text}
                      </button>
                    ))}
                  </div>
                </Field>
                {hasPhone === true && (
                  <Field label="Telefonni darsga olib keladimi?" group>
                    <div className="flex flex-wrap gap-2">
                      {([[true, "Ha, olib keladi"], [false, "Yöq"]] as const).map(([value, text]) => (
                        <button type="button" key={text} aria-pressed={bringsPhone === value} onClick={() => setBringsPhone(bringsPhone === value ? null : value)} className={cchip(bringsPhone === value)}>
                          {bringsPhone === value && <Check size={13} />}{text}
                        </button>
                      ))}
                    </div>
                  </Field>
                )}
              </div>
            </SectionCard>

            <SectionCard number="4" title="Ota-ona va qöşimça ma’lumotlar" note="Boğlaniş uçun ota-ona ma’lumotlari va manba">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Otaning ismi">
                  <input value={form.father_name} onChange={event => updateField("father_name", event.target.value)} placeholder="Ism, familiya" autoComplete="off" className={todo("father_name")} />
                </Field>
                <Field label="Otaning iş joyi">
                  <input value={form.father_job} onChange={event => updateField("father_job", event.target.value)} placeholder="Iş joyi" className={todo("father_job")} />
                </Field>
                <Field label="Ota telefonlari" group className="sm:col-span-2">
                  <PhoneList
                    mainLabel="Ota telefoni"
                    main={form.father_phone}
                    extras={form.father_extra_phones}
                    mainClass={todo("father_phone")}
                    onMain={value => updatePhone("father_phone", value)}
                    onExtras={list => updateField("father_extra_phones", list)}
                  />
                </Field>
                <Field label="Onaning ismi">
                  <input value={form.mother_name} onChange={event => updateField("mother_name", event.target.value)} placeholder="Ism, familiya" autoComplete="off" className={todo("mother_name")} />
                </Field>
                <Field label="Onaning iş joyi">
                  <input value={form.mother_job} onChange={event => updateField("mother_job", event.target.value)} placeholder="Iş joyi" className={todo("mother_job")} />
                </Field>
                <Field label="Ona telefonlari" group className="sm:col-span-2">
                  <PhoneList
                    mainLabel="Ona telefoni"
                    main={form.mother_phone}
                    extras={form.mother_extra_phones}
                    mainClass={todo("mother_phone")}
                    onMain={value => updatePhone("mother_phone", value)}
                    onExtras={list => updateField("mother_extra_phones", list)}
                  />
                </Field>
                <Field label="Biz haqimizda qayerdan eşitdi" group className="sm:col-span-2">
                  <div className="flex flex-wrap gap-2">
                    {SOURCES.map(source => (
                      <button type="button" key={source} aria-pressed={form.source === source} onClick={() => updateField("source", source)} className={chip(form.source === source)}>{source}</button>
                    ))}
                  </div>
                </Field>
              </div>
            </SectionCard>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-4">
            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900">Anketa töliqligi</h3>
                <span className={`text-xs font-bold ${levelStyle.text}`}>{LEVEL_LABEL[completeness.level]} · {completeness.filled} / {completeness.total}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={completeness.total} aria-valuenow={completeness.filled} aria-label="Töldirilgan maydonlar">
                <div className={`h-full rounded-full transition-all ${levelStyle.bar}`} style={{ width: `${Math.round((completeness.filled / completeness.total) * 100)}%` }} />
              </div>
              {completeness.missing.length > 0 ? (
                <div className="mt-4" aria-live="polite">
                  <p className={`flex items-center gap-1.5 text-xs font-bold ${levelStyle.text}`}><CircleAlert size={14} /> Yetişmaydi</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {completeness.missing.map(label => <li key={label} className={`rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${levelStyle.chip}`}>{label}</li>)}
                  </ul>
                  <p className="mt-3 text-xs leading-5 text-gray-500">Çala anketa ham saqlanadi. Faqat töliq anketa KPI uçun hisoblanadi.</p>
                </div>
              ) : (
                <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-green-700"><CircleCheck size={16} /> Anketa töliq töldirilgan</p>
              )}
              {formatErrors.length > 0 && (
                <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">Tuzating: {formatErrors.join(", ")}.</p>
              )}
              {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
              <button type="button" onClick={() => void saveStudent()} disabled={saving || !canSave} className={`${primaryButton} mt-4 w-full`}>
                {saving ? <><Loader2 size={16} className="animate-spin" /> Saqlanmoqda…</> : <>Saqlaş <ArrowRight size={16} /></>}
              </button>
              {required.length > 0 && <p className="mt-2 text-center text-xs text-gray-600"><span className="text-red-500">*</span> Saqlaş uçun majburiy: {required.join(", ")}.</p>}
            </section>
          </aside>
        </div>
      )}

      {stage === "saved" && (
        <section className="mx-auto max-w-xl rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-green-50 text-green-600"><Check size={32} /></span>
          <p className="mt-5 text-xs font-bold uppercase tracking-wide text-green-700">{editId ? "Anketa yangilandi" : "Imtihon navbatiga qöşildi"}</p>
          <h3 className="mt-1 text-2xl font-extrabold text-gray-900">{editId ? `${form.full_name} anketasi saqlandi` : `${form.full_name} röyxatga olindi`}</h3>
          <div className="mt-3 flex justify-center"><CompletenessBadge value={saved ?? undefined} /></div>
          {saved && saved.missing.length > 0 && <p className="mt-2 text-xs text-gray-500">Yetişmaydi: {saved.missing.join(", ")}.</p>}
          <p className="mt-3 text-sm leading-6 text-gray-600">Öquvçi imtihon navbatida. Examiner «Imtihon» sahifasida testni oçib beradi, öquvçi planşetda javob beradi.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {onExit && <button type="button" onClick={onExit} className={secondaryButton}><ArrowLeft size={16} /> Öquvçilar röyxati</button>}
            {!editId && <button type="button" onClick={startOver} className={primaryButton}>Yangi öquvçini röyxatga oliş <ArrowRight size={16} /></button>}
          </div>
        </section>
      )}
    </div>
  );
}

/** Asosiy raqam va "+" bilan istalgancha qo'shimcha raqam. */
function PhoneList({ mainLabel, main, extras, mainClass, onMain, onExtras }: {
  mainLabel: string; main: string; extras: string[]; mainClass: string;
  onMain: (value: string) => void; onExtras: (list: string[]) => void;
}) {
  const input = (value: string, label: string, className: string, onChange: (value: string) => void) => (
    <PhoneInput aria-label={label} value={value} onChange={onChange} placeholder="+998 00 000 00 00" className={className} />
  );
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {input(main, mainLabel, mainClass, onMain)}
          {getPhoneError(main) && <small role="alert" className="mt-1 block text-xs font-medium text-red-600">{getPhoneError(main)}</small>}
        </div>
        <button type="button" onClick={() => onExtras([...extras, ""])} aria-label={`${mainLabel}: yana raqam qöşiş`} title="Yana raqam qöşiş" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] border border-gray-200 bg-white text-gray-700 transition hover:border-green-500 hover:text-green-700">
          <Plus size={18} />
        </button>
      </div>
      {extras.map((phone, index) => (
        <div className="flex items-start gap-2" key={index}>
          <div className="min-w-0 flex-1">
            {input(phone, `${mainLabel}: qöşimça raqam ${index + 1}`, inputClass, value => onExtras(extras.map((item, at) => (at === index ? value : item))))}
            {getPhoneError(phone) && <small role="alert" className="mt-1 block text-xs font-medium text-red-600">{getPhoneError(phone)}</small>}
          </div>
          <button type="button" onClick={() => onExtras(extras.filter((_, at) => at !== index))} aria-label={`Qöşimça raqam ${index + 1} ni öçiriş`} title="Öçiriş" className="grid h-11 w-11 shrink-0 place-items-center rounded-[10px] border border-gray-200 bg-white text-gray-500 transition hover:border-red-300 hover:text-red-600">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

/** Anketadagi kurslar (bazadan): yo'nalish tanlansa, uning kurslari pastda ochiladi. */
function CoursePicker({ courses, onToggle }: { courses: string[]; onToggle: (course: string) => void }) {
  const [open, setOpen] = useState<string[]>([]);
  const { courses: catalog, error } = useCourseCatalog();
  const items = (key: CourseGroupKey) => (catalog ?? []).filter(course => course.groupKey === key);
  const directions: Array<{ id: CourseGroupKey; label: string; names: string[] }> = ([
    { id: "english", label: "Ingliz tili" },
    { id: "sat", label: "SAT" },
    { id: "languages", label: "Boşqa tillar" },
    { id: "school", label: "Maktab fanlari" },
    { id: "kids", label: "Kids guruhlari" },
    { id: "other", label: "Boşqa kurslar" },
  ] as const).map(direction => ({ ...direction, names: items(direction.id).map(course => course.name) })).filter(direction => direction.names.length > 0);
  const president = items("president");
  const toggleOpen = (id: string) => setOpen(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id]));
  /** Yopiq yo'nalishlardagi tanlangan kurslar alohida ko'rsatiladi. */
  const hidden = courses.filter(name => directions.some(direction => !open.includes(direction.id) && direction.names.includes(name)));

  const courseChip = (name: string, label: string, duration: string) => {
    const active = courses.includes(name);
    return (
      <button type="button" key={name} aria-pressed={active} onClick={() => onToggle(name)} className={cchip(active)}>
        {active && <Check size={13} />}{label}{duration && <small className="text-[11px] font-medium opacity-60">{duration}</small>}
      </button>
    );
  };
  const panel = (id: string, children: ReactNode) => open.includes(id) && (
    <div key={id} className="rounded-xl border border-gray-200 bg-gray-50/60 p-2.5">{children}</div>
  );
  const chips = (key: CourseGroupKey, strip?: RegExp) => items(key).map(course => courseChip(course.name, strip ? course.name.replace(strip, "") : course.name, course.duration));

  if (error) return <p className="text-sm text-red-600" role="alert">{error}</p>;
  if (!catalog) return <p className="text-sm text-gray-500">Kurslar yuklanmoqda…</p>;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Kurs yönalişlari">
        {directions.map(direction => {
          const picked = direction.names.filter(name => courses.includes(name)).length;
          const isOpen = open.includes(direction.id);
          return (
            <button type="button" key={direction.id} aria-expanded={isOpen} onClick={() => toggleOpen(direction.id)} className={`inline-flex min-h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-[13px] font-bold transition ${isOpen ? "border-gray-900 bg-gray-100 text-gray-900" : "border-gray-300 bg-white text-gray-800 hover:border-gray-900"}`}>
              {direction.label}
              {picked > 0 && <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-green-600 px-1 text-[11px] font-bold text-white">{picked}</span>}
              <ChevronDown size={13} className={`transition ${isOpen ? "rotate-180" : ""}`} />
            </button>
          );
        })}
        {president.map(course => courseChip(course.name, course.name === "Prezident maktabi: Matematika (PM)" ? "Prezident maktabi (PM)" : course.name, course.duration))}
      </div>

      {directions.map(direction => panel(direction.id, <div className="flex flex-wrap gap-1.5">{chips(direction.id, direction.id === "kids" ? /^Kids: / : undefined)}</div>))}

      {hidden.length > 0 && (
        <div className="flex flex-wrap items-center gap-1" aria-label="Tanlangan kurslar">
          <span className="mr-1 text-xs font-semibold text-gray-500">Tanlangan:</span>
          {hidden.map(name => (
            <span key={name} className="inline-flex items-center gap-0.5 rounded-md bg-green-50 py-0.5 pl-2 pr-0.5 text-xs font-semibold text-green-800">
              {name}
              <button type="button" onClick={() => onToggle(name)} aria-label={`${name} ni olib taşlaş`} className="grid h-4 w-4 place-items-center rounded text-green-700 hover:bg-green-100"><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Format xatolari: to'ldirilgan, lekin noto'g'ri qiymatlar (bo'sh maydon xato emas). */
function getFormatErrors(form: StudentForm) {
  const errors: string[] = [];
  if (form.grade.trim() && !GRADE_OPTIONS.includes(form.grade)) errors.push("sinfni röyxatdan tanlang");
  if (form.district.trim() && !KHOREZM_DISTRICTS.includes(form.district)) errors.push("tuman yoki şaharni röyxatdan tanlang");
  const phones: Array<[string, string[]]> = [
    ["öquvçi telefoni", [form.phone1, ...form.extra_phones]],
    ["ota telefoni", [form.father_phone, ...form.father_extra_phones]],
    ["ona telefoni", [form.mother_phone, ...form.mother_extra_phones]],
  ];
  for (const [label, list] of phones) {
    if (list.some(phone => phone.trim() && !isValidUzPhone(phone))) errors.push(`${label} formati`);
  }
  return errors;
}

function getPhoneError(value: string) {
  return value.trim() && !isValidUzPhone(value) ? "Raqam +998 dan keyin 9 ta raqamdan iborat bölişi kerak." : "";
}

function SectionCard({ number, title, note, children }: { number: string; title: string; note: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gray-900 text-xs font-bold text-white">{number}</span>
        <div>
          <h3 className="text-base font-bold leading-5 text-gray-900">{title}</h3>
          <p className="text-xs text-gray-500">{note}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

function Field({ label, children, className = "", error, warning, group, required }: { label: string; children: ReactNode; className?: string; error?: string; warning?: string; group?: boolean; required?: boolean }) {
  const head = (
    <span className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-gray-700">{label}{required && <span className="text-red-500" title="Majburiy" aria-hidden>*</span>}</span>
  );
  const note = (
    <>
      {error && <small role="alert" className="mt-1 block text-xs font-medium text-red-600">{error}</small>}
      {warning && <small role="status" className="mt-1 block text-xs font-medium text-amber-700">{warning}</small>}
    </>
  );
  return group
    ? <div role="group" aria-label={label} className={className}>{head}{children}{note}</div>
    : <label className={`block ${className}`}>{head}{children}{note}</label>;
}
