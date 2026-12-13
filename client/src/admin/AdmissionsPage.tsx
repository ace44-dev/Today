import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, Check, CircleAlert, CircleCheck, ClipboardList, Loader2, Mic, Sparkles, Square, UserPlus, TriangleAlert,
} from "lucide-react";
import { parseStudentTranscript } from "../qabul/localParser";
import { EMPTY_FORM, type StudentForm } from "../qabul/student";
import { extractStudentIntake, findIntakeDuplicates, submitStudentIntake } from "../services/api";
import { CEFR_LEVELS, TIME_SLOTS, hasCefrSubject, type CefrLevel } from "../qabul/flowTypes";
import { KHOREZM_DISTRICTS, mahallasOf } from "./khorezmAddress";
import { loadStreets, streetsIn, type StreetMap } from "./khorezmStreets";
import ComboField from "./ComboField";
import { inputClass, primaryButton, secondaryButton } from "./ui";

const SUBJECTS = [
  "Ona tili va adabiyoti", "Fizika", "Rus tili va adabiyoti", "IELTS",
  "Tarix", "Biologiya", "Huquq", "Geografiya", "Matematika", "Kimyo",
  "Ingliz tili", "Turk tili",
];
const SOURCES = ["Telegram", "Instagram", "Televidenie", "Do'stimdan"];
const GRADE_OPTIONS = [
  ...Array.from({ length: 11 }, (_, index) => `${index + 1}-sinf`),
  "Tayyorlov sinfi", "Maktabni tamomlagan", "Talaba",
];
type Stage = "record" | "review" | "saved";

/** Suhbatda beriladigan savollar; qaysi maydon(lar) javobdan aniqlansa, savol belgilanadi. */
const GUIDE: Array<{ question: string; keys: Array<keyof StudentForm> }> = [
  { question: "Ism va familiyangiz?", keys: ["full_name"] },
  { question: "Telefon raqamingiz?", keys: ["phone1"] },
  { question: "Nechanchi sinfda o‘qiysiz, qaysi maktabda?", keys: ["grade", "school"] },
  { question: "Qaysi fanlarni o‘rganmoqchisiz?", keys: ["subjects"] },
  { question: "Qayerda yashaysiz (tuman, mahalla)?", keys: ["district", "mahalla"] },
  { question: "Ota-onangiz kim, telefon raqamlari?", keys: ["father_name", "father_phone", "mother_name", "mother_phone"] },
  { question: "Biz haqimizda qayerdan eshitdingiz?", keys: ["source"] },
  { question: "O‘qishdan maqsadingiz nima?", keys: ["goal"] },
];

type SpeechAlternativeLike = { transcript: string };
type SpeechResultLike = { isFinal: boolean; 0: SpeechAlternativeLike };
type SpeechResultEventLike = { resultIndex: number; results: ArrayLike<SpeechResultLike> };
type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type SpeechWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const hasValue = (value: unknown) => (Array.isArray(value) ? value.length > 0 : Boolean(String(value ?? "").trim()));
const chip = (active: boolean) =>
  `inline-flex min-h-9 items-center gap-1.5 rounded-[10px] border px-3 text-sm font-semibold transition ${
    active ? "border-green-600 bg-green-50 text-green-800" : "border-gray-200 bg-white text-gray-700 hover:border-green-500"
  }`;

export default function AdmissionsPage({ onExit }: { onExit?: () => void } = {}) {
  const [stage, setStage] = useState<Stage>("record");
  /** Ko'chalar ro'yxati (katta fayl) birinchi ochilganda alohida yuklanadi. */
  const [streets, setStreets] = useState<StreetMap | null>(null);
  const [transcript, setTranscript] = useState("");
  const [saving, setSaving] = useState(false);
  const [extracting, setExtracting] = useState(false);
  /** AI ishlamasa, oddiy tahlil ishlatilgani haqida xabar. */
  const [aiNote, setAiNote] = useState("");
  /** AI ishonmagan maydonlar: menejer tekshirishi kerak. */
  const [uncertain, setUncertain] = useState<Array<keyof StudentForm>>([]);
  const [duplicates, setDuplicates] = useState<Array<{ id: string; fullName: string; createdAt: string }>>([]);
  const [listening, setListening] = useState(false);
  const [speechMessage, setSpeechMessage] = useState("");
  const [error, setError] = useState("");
  const [form, setForm] = useState<StudentForm>(EMPTY_FORM);
  /** Suhbat matnidan avtomatik to'ldirilgan maydonlar (anketada belgilanadi). */
  const [fromInterview, setFromInterview] = useState<Array<keyof StudentForm>>([]);
  /** Ixtiyoriy: o'quvchi o'zini shu CEFR darajasida deb aytsa, imtihon skill testlari bilan o'tadi. */
  const [cefr, setCefr] = useState<CefrLevel | "">("");
  /** O'quvchiga qulay dars vaqtlari. */
  const [slots, setSlots] = useState<string[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const mahallaOptions = mahallasOf(form.district);
  const streetOptions = streetsIn(streets, form.district, form.mahalla);
  /** Ro'yxatda bo'lmagan, qo'lda yozilgan qiymat haqida kichik eslatma. */
  const manualHint = (value: string, options: string[]) => (value.trim() && options.length > 0 && !options.includes(value) ? "Ro‘yxatda yo‘q, qo‘lda yozildi." : undefined);

  const missingFields = getMissingFields(form);
  const totalRequired = REQUIRED_TEXT_FIELDS.length + 2;
  const filledCount = Math.max(0, totalRequired - missingFields.length);
  const detected = useMemo(() => parseStudentTranscript(transcript), [transcript]);
  const answered = GUIDE.map(item => item.keys.some(key => hasValue(detected[key])));

  useEffect(() => () => recognitionRef.current?.stop(), []);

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

  function toggleListening() {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechMessage("Bu brauzer nutqni matnga aylantirishni qo‘llamaydi. Matnni qo‘lda kiriting.");
      return;
    }
    const recognition = new Recognition();
    recognition.lang = "uz-UZ";
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = event => {
      const spoken = Array.from({ length: event.results.length - event.resultIndex }, (_, index) =>
        event.results[event.resultIndex + index][0].transcript,
      ).join("");
      if (spoken.trim()) setTranscript(current => `${current}${current && !/\s$/.test(current) ? " " : ""}${spoken}`);
    };
    recognition.onerror = event => {
      setListening(false);
      setSpeechMessage(event.error === "not-allowed"
        ? "Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan ruxsat bering yoki matnni qo‘lda yozing."
        : "Ovoz aniqlanmadi. Qayta urinib ko‘ring yoki matnni qo‘lda kiriting.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setSpeechMessage("Ovoz matnga aylanmoqda. Suhbat tugagach, tugmani yana bosing.");
    try {
      recognition.start();
      setListening(true);
    } catch {
      setSpeechMessage("Mikrofon ishga tushmadi. Sahifani HTTPS yoki localhost orqali ochib, qayta urinib ko‘ring.");
    }
  }

  /** Oddiy (lokal) tahlil natijasini anketa qiymatlariga keltiradi. */
  function localExtract(): Partial<StudentForm> {
    const extracted = parseStudentTranscript(transcript);
    if (extracted.birth_date) extracted.birth_date = normalizeBirthDate(extracted.birth_date);
    if (extracted.grade) {
      const gradeNumber = extracted.grade.match(/^(\d{1,2})\s*[- ]?sinf$/i)?.[1];
      extracted.grade = gradeNumber ? `${Number(gradeNumber)}-sinf` : (GRADE_OPTIONS.includes(extracted.grade) ? extracted.grade : "");
    }
    if (extracted.district && !KHOREZM_DISTRICTS.includes(extracted.district)) extracted.district = "";
    for (const key of ["phone1", "phone2", "father_phone", "mother_phone"] as const) {
      if (extracted[key]) extracted[key] = formatUzPhone(extracted[key]);
    }
    return extracted;
  }

  async function extractFields() {
    setError("");
    setAiNote("");
    setExtracting(true);
    let merged: Partial<StudentForm> = localExtract();
    let flagged: Array<keyof StudentForm> = [];
    try {
      const ai = await extractStudentIntake(transcript);
      merged = { ...merged, ...(ai.fields as Partial<StudentForm>) };
      flagged = ai.uncertain as Array<keyof StudentForm>;
    } catch (cause) {
      setAiNote(cause instanceof Error && cause.message ? `${cause.message}` : "AI yordamchi ishlamadi, oddiy tahlil ishlatildi. Anketani tekshiring.");
    } finally {
      setExtracting(false);
    }
    setFromInterview((Object.keys(merged) as Array<keyof StudentForm>).filter(key => hasValue(merged[key])));
    setUncertain(flagged);
    setForm(current => ({ ...current, ...merged, medium: merged.medium || current.medium || "O'zbek" }));
    setStage("review");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goManual() {
    setError("");
    setAiNote("");
    setFromInterview([]);
    setUncertain([]);
    setForm(current => ({ ...current, medium: current.medium || "O'zbek" }));
    setStage("review");
  }

  function updateField<K extends keyof StudentForm>(key: K, value: StudentForm[K]) {
    setForm(current => ({ ...current, [key]: value }));
  }

  function updatePhone(key: "phone1" | "phone2" | "father_phone" | "mother_phone", value: string) {
    updateField(key, formatUzPhone(value));
  }

  function toggleSubject(subject: string) {
    setForm(current => ({
      ...current,
      subjects: current.subjects.includes(subject)
        ? current.subjects.filter(item => item !== subject)
        : [...current.subjects, subject],
    }));
  }

  async function saveStudent() {
    setSaving(true);
    setError("");
    try {
      await submitStudentIntake({
        ...form,
        claimed_cefr: cefr && hasCefrSubject(form.subjects) ? cefr : undefined,
        preferred_times: slots,
      });
      setStage("saved");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (cause) {
      setError(cause instanceof Error && cause.message
        ? cause.message
        : "Ma’lumotni saqlab bo‘lmadi. Bazaga ulanishni tekshirib, qayta urinib ko‘ring.");
    } finally {
      setSaving(false);
    }
  }

  function startOver() {
    setForm(EMPTY_FORM);
    setFromInterview([]);
    setUncertain([]);
    setAiNote("");
    setDuplicates([]);
    setCefr("");
    setSlots([]);
    setTranscript("");
    setError("");
    setStage("record");
  }

  /** Suhbatdan to'ldirilgan maydon belgisi. */
  const tag = (key: keyof StudentForm): FieldTag | undefined => {
    if (!hasValue(form[key])) return undefined;
    if (uncertain.includes(key)) return { text: "Tekshiring", warn: true };
    return fromInterview.includes(key) ? { text: "Suhbatdan" } : undefined;
  };
  /** To'ldirilmagan majburiy maydon: sariq ramka. */
  const todo = (key: keyof StudentForm, extra = "") =>
    `${inputClass} ${extra} ${!hasValue(form[key]) || uncertain.includes(key) ? "!border-amber-300 !bg-amber-50/40" : ""}`;

  const steps: Array<{ id: Stage; label: string }> = [
    { id: "record", label: "Suhbat" },
    { id: "review", label: "Anketa" },
    { id: "saved", label: "Imtihon navbati" },
  ];
  const stepIndex = steps.findIndex(step => step.id === stage);

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><UserPlus size={24} /></span>
        <div>
          <h2>Yangi o‘quvchi qabuli</h2>
          <p>Suhbat o‘tkazing, anketani tekshiring va o‘quvchini imtihon navbatiga qo‘shing.</p>
        </div>
        <ol className="ml-auto hidden items-center gap-2 md:flex" aria-label="Qabul bosqichlari">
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

      {stage === "record" && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="space-y-5">
            <section className="rounded-2xl border border-gray-200 bg-white p-5 text-center">
              <button
                type="button"
                onClick={toggleListening}
                aria-pressed={listening}
                aria-label={listening ? "Suhbat yozuvini to‘xtatish" : "Suhbat yozuvini boshlash"}
                className={`relative mx-auto grid h-20 w-20 place-items-center rounded-full text-white shadow-lg transition ${listening ? "bg-red-600 hover:bg-red-700" : "bg-green-600 hover:bg-green-700"}`}
              >
                {listening && <span className="absolute inset-0 animate-ping rounded-full bg-red-500/40" aria-hidden />}
                <span className="relative">{listening ? <Square size={26} /> : <Mic size={28} />}</span>
              </button>
              <p className="mt-3 text-sm font-semibold text-gray-900">{listening ? "Yozuv ketyapti, to‘xtatish uchun bosing" : "Ovozli yozuvni boshlash"}</p>
              <p className="mt-1 text-xs text-gray-500">{speechMessage || "Mikrofonni bosing va savollarni bering. Ovoz matnga aylanadi."}</p>
            </section>

            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-gray-900"><ClipboardList size={16} className="text-green-700" /> Suhbat savollari</h3>
                <span className="text-xs font-semibold text-gray-500">{answered.filter(Boolean).length} / {GUIDE.length}</span>
              </div>
              <ol className="space-y-2">
                {GUIDE.map((item, index) => (
                  <li key={item.question} className="flex items-start gap-2.5 text-sm">
                    <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${answered[index] ? "bg-green-600 text-white" : "bg-gray-100 text-gray-500"}`}>
                      {answered[index] ? <Check size={12} /> : index + 1}
                    </span>
                    <span className={answered[index] ? "text-gray-500 line-through decoration-gray-300" : "text-gray-800"}>{item.question}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs leading-5 text-gray-500">Javob matndan aniqlansa, savol belgilanadi. Aniqlanmagan ma’lumotni keyingi bosqichda qo‘lda to‘ldirasiz.</p>
            </section>
          </div>

          <section className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Suhbat matni</h3>
                <p className="text-xs text-gray-500">{listening ? "Nutq tinglanmoqda…" : "Matnni shu yerga yozing yoki ovozdan tushgan matnni tuzating."}</p>
              </div>
              <span className="text-xs font-semibold text-gray-400">{transcript.length} belgi</span>
            </div>
            <textarea
              aria-label="Suhbat matni"
              value={transcript}
              onChange={event => setTranscript(event.target.value)}
              rows={13}
              placeholder="Masalan: Mening ismim Ali Valiyev, telefon +998 90 123 45 67. 9-sinfda 12-maktabda o‘qiyman, ingliz tilini o‘rganmoqchiman… yoki qisqacha: Ali 9-sinf 901234567 ingliz Shovot"
              className="block w-full resize-y rounded-xl border border-gray-200 bg-white px-3.5 py-3 text-[15px] leading-6 text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-green-500 focus:ring-4 focus:ring-green-500/20"
            />
            <p className="mt-2 text-xs text-gray-500">AI yordamchi matndan anketani o‘zi to‘ldiradi. Qisqa yozuv ham yetadi: «Ali 9-sinf 901234567 ingliz Shovot». Ism yoki raqam noto‘g‘ri tushsa, shu yerda tuzating.</p>
            {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={goManual} disabled={listening || extracting} className={secondaryButton}>Suhbatsiz, qo‘lda to‘ldirish</button>
              <button type="button" onClick={() => void extractFields()} disabled={listening || extracting || !transcript.trim()} className={primaryButton}>
                {extracting ? <><Loader2 size={16} className="animate-spin" /> Tahlil qilinmoqda…</> : <><Sparkles size={16} /> Anketani to‘ldirish <ArrowRight size={16} /></>}
              </button>
            </div>
          </section>
        </div>
      )}

      {stage === "review" && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="space-y-5">
            {aiNote && <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"><TriangleAlert size={16} className="mt-0.5 shrink-0" />{aiNote}</p>}
            {uncertain.length > 0 && <p role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800"><TriangleAlert size={16} className="mt-0.5 shrink-0" />AI quyidagi maydonlarga ishonmadi, «Tekshiring» belgisini ko‘ring.</p>}
            <SectionCard number="1" title="Asosiy ma’lumotlar" note="Imtihonga qo‘yishdan oldin kerak bo‘ladigan ma’lumotlar">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Familiya, ism, sharifi" className="sm:col-span-2" tag={tag("full_name")}>
                  <input value={form.full_name} onChange={event => updateField("full_name", event.target.value)} placeholder="Masalan, Aliyev Ali Anvar o‘g‘li" autoComplete="name" className={todo("full_name")} />
                </Field>
                <Field label="Asosiy telefon" tag={tag("phone1")} error={getPhoneError(form.phone1)} warning={duplicates.length ? `Bu raqam bilan ${duplicates.map(item => `${item.fullName} (${new Date(item.createdAt).toLocaleDateString("uz-UZ")})`).join(", ")} oldin ro‘yxatga olingan. Takroriy emasligini tekshiring.` : undefined}>
                  <input type="tel" inputMode="tel" autoComplete="tel" value={form.phone1} onChange={event => updatePhone("phone1", event.target.value)} placeholder="+998 00 000 00 00" className={todo("phone1")} />
                </Field>
                <Field label="Telefon 2" tag={tag("phone2")} error={getPhoneError(form.phone2)}>
                  <input type="tel" inputMode="tel" autoComplete="tel" value={form.phone2} onChange={event => updatePhone("phone2", event.target.value)} placeholder="+998 00 000 00 00" className={todo("phone2")} />
                </Field>
                <Field label="Tug‘ilgan sana" tag={tag("birth_date")}>
                  <input type="date" autoComplete="bday" value={form.birth_date} onChange={event => updateField("birth_date", event.target.value)} className={todo("birth_date")} />
                </Field>
                <Field label="Sinf" tag={tag("grade")}>
                  <select value={form.grade} onChange={event => updateField("grade", event.target.value)} className={todo("grade")}>
                    <option value="">Sinfni tanlang</option>
                    {GRADE_OPTIONS.map(grade => <option value={grade} key={grade}>{grade}</option>)}
                  </select>
                </Field>
              </div>
            </SectionCard>

            <SectionCard number="2" title="Manzil" note="Tumanni tanlang, mahalla va ko‘chani yozib qidiring">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tuman / shahar" tag={tag("district")}>
                  <select
                    value={form.district}
                    onChange={event => { updateField("district", event.target.value); updateField("mahalla", ""); updateField("street", ""); }}
                    className={todo("district")}
                  >
                    <option value="">Tuman yoki shaharni tanlang</option>
                    {KHOREZM_DISTRICTS.map(district => <option value={district} key={district}>{district}</option>)}
                  </select>
                </Field>
                <Field label="Mahalla / qishloq" tag={tag("mahalla")}>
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
                <Field label="Ko‘cha" tag={tag("street")}>
                  <ComboField
                    value={form.street}
                    options={streetOptions}
                    disabled={!form.mahalla}
                    placeholder={!form.mahalla ? "Avval mahallani tanlang" : streetOptions.length ? "Ko‘chani tanlang yoki yozing" : "Ko‘cha nomi"}
                    className={todo("street")}
                    hint={manualHint(form.street, streetOptions) ?? (form.mahalla && streetOptions.length === 0 ? "Bu mahalla uchun ro‘yxat yo‘q, ko‘cha nomini yozing." : undefined)}
                    onChange={value => updateField("street", value)}
                  />
                </Field>
                <Field label="Uy raqami" tag={tag("house_no")}>
                  <input value={form.house_no} onChange={event => updateField("house_no", event.target.value)} placeholder="Uy / xonadon" className={todo("house_no")} />
                </Field>
              </div>
            </SectionCard>

            <SectionCard number="3" title="O‘qish va fanlar" note="O‘qish joyi, ta’lim tili va kirish testi uchun fanlar">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Maktab yoki o‘qish joyi" tag={tag("school")}>
                  <input value={form.school} onChange={event => updateField("school", event.target.value)} placeholder="Masalan, 12-maktab" autoComplete="organization" className={todo("school")} />
                </Field>
                <Field label="Ta’lim tili" group tag={tag("medium")}>
                  <div className="flex flex-wrap gap-2">
                    {["O'zbek", "Rus"].map(language => (
                      <button type="button" key={language} aria-pressed={form.medium === language} onClick={() => updateField("medium", language)} className={chip(form.medium === language)}>{language}</button>
                    ))}
                  </div>
                </Field>
                <Field label="Qiziqtirgan fanlar" group className="sm:col-span-2" tag={tag("subjects")}>
                  <div className="flex flex-wrap gap-2">
                    {SUBJECTS.map(subject => {
                      const active = form.subjects.includes(subject);
                      return (
                        <button type="button" key={subject} aria-pressed={active} onClick={() => toggleSubject(subject)} className={chip(active)}>
                          {active && <Check size={14} />}{subject}
                        </button>
                      );
                    })}
                  </div>
                </Field>
                {hasCefrSubject(form.subjects) && (
                  <Field label="CEFR darajasi (ixtiyoriy)" group className="sm:col-span-2">
                    <div className="flex flex-wrap gap-2">
                      {CEFR_LEVELS.map(level => (
                        <button type="button" key={level} aria-pressed={cefr === level} onClick={() => setCefr(current => (current === level ? "" : level))} className={chip(cefr === level)}>{level}</button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-gray-500">O‘quvchi o‘zini shu darajada desa belgilang: imtihon listening va reading testlari bilan o‘tadi. Belgilanmasa oddiy daraja testi beriladi.</p>
                  </Field>
                )}
                <Field label="Qulay dars vaqti (ixtiyoriy)" group className="sm:col-span-2">
                  <div className="flex flex-wrap gap-2">
                    {TIME_SLOTS.map(slot => {
                      const active = slots.includes(slot);
                      return (
                        <button type="button" key={slot} aria-pressed={active} onClick={() => setSlots(current => (active ? current.filter(item => item !== slot) : [...current, slot]))} className={chip(active)}>
                          {active && <Check size={14} />}{slot}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              </div>
            </SectionCard>

            <SectionCard number="4" title="Ota-ona va qo‘shimcha" note="Bog‘lanish uchun ota-ona ma’lumotlari">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Otaning ismi" tag={tag("father_name")}>
                  <input value={form.father_name} onChange={event => updateField("father_name", event.target.value)} placeholder="Ism, familiya" autoComplete="off" className={todo("father_name")} />
                </Field>
                <Field label="Otaning kasbi" tag={tag("father_job")}>
                  <input value={form.father_job} onChange={event => updateField("father_job", event.target.value)} placeholder="Kasbi" className={todo("father_job")} />
                </Field>
                <Field label="Ota telefoni" tag={tag("father_phone")} error={getPhoneError(form.father_phone)}>
                  <input type="tel" inputMode="tel" value={form.father_phone} onChange={event => updatePhone("father_phone", event.target.value)} placeholder="+998 00 000 00 00" className={todo("father_phone")} />
                </Field>
                <Field label="Onaning ismi" tag={tag("mother_name")}>
                  <input value={form.mother_name} onChange={event => updateField("mother_name", event.target.value)} placeholder="Ism, familiya" autoComplete="off" className={todo("mother_name")} />
                </Field>
                <Field label="Onaning kasbi" tag={tag("mother_job")}>
                  <input value={form.mother_job} onChange={event => updateField("mother_job", event.target.value)} placeholder="Kasbi" className={todo("mother_job")} />
                </Field>
                <Field label="Ona telefoni" tag={tag("mother_phone")} error={getPhoneError(form.mother_phone)}>
                  <input type="tel" inputMode="tel" value={form.mother_phone} onChange={event => updatePhone("mother_phone", event.target.value)} placeholder="+998 00 000 00 00" className={todo("mother_phone")} />
                </Field>
                <Field label="Biz haqimizda qayerdan eshitdi" group className="sm:col-span-3" tag={tag("source")}>
                  <div className="flex flex-wrap gap-2">
                    {SOURCES.map(source => (
                      <button type="button" key={source} aria-pressed={form.source === source} onClick={() => updateField("source", source)} className={chip(form.source === source)}>{source}</button>
                    ))}
                  </div>
                </Field>
                <Field label="O‘qishdan maqsad" className="sm:col-span-3" tag={tag("goal")}>
                  <textarea rows={3} value={form.goal} onChange={event => updateField("goal", event.target.value)} placeholder="O‘quvchi qanday natijaga erishmoqchi?" className={`${todo("goal")} h-auto min-h-[84px] py-2.5`} />
                </Field>
              </div>
            </SectionCard>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-4">
            <section className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-gray-900">Tekshiruv</h3>
                <span className="text-xs font-semibold text-gray-500">{filledCount} / {totalRequired}</span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuemin={0} aria-valuemax={totalRequired} aria-valuenow={filledCount} aria-label="To‘ldirilgan maydonlar">
                <div className="h-full rounded-full bg-green-600 transition-all" style={{ width: `${Math.round((filledCount / totalRequired) * 100)}%` }} />
              </div>
              {missingFields.length > 0 ? (
                <div className="mt-4" aria-live="polite">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700"><CircleAlert size={14} /> To‘ldirish kerak</p>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {missingFields.map(label => <li key={label} className="rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">{label}</li>)}
                  </ul>
                </div>
              ) : (
                <p className="mt-4 flex items-center gap-1.5 text-sm font-semibold text-green-700"><CircleCheck size={16} /> Hamma maydon to‘ldirilgan</p>
              )}
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl bg-gray-50 p-3">
                <input type="checkbox" checked={form.consent} onChange={event => updateField("consent", event.target.checked)} className="mt-0.5 h-4 w-4 accent-green-600" />
                <span className="text-sm leading-5"><b className="font-semibold text-gray-900">Saqlashga rozilik olindi</b><small className="block text-xs text-gray-500">O‘quvchi yoki ota-onasi anketa ma’lumotlarini saqlashga rozilik berdi.</small></span>
              </label>
              {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
              <button type="button" onClick={() => void saveStudent()} disabled={saving || missingFields.length > 0} className={`${primaryButton} mt-4 w-full`}>
                {saving ? <><Loader2 size={16} className="animate-spin" /> Saqlanmoqda…</> : <>Tasdiqlash va saqlash <ArrowRight size={16} /></>}
              </button>
              <button type="button" onClick={() => setStage("record")} disabled={saving} className={`${secondaryButton} mt-2 w-full`}><ArrowLeft size={16} /> Suhbatga qaytish</button>
            </section>
          </aside>
        </div>
      )}

      {stage === "saved" && (
        <section className="mx-auto max-w-xl rounded-2xl border border-gray-200 bg-white p-8 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-green-50 text-green-600"><Check size={32} /></span>
          <p className="mt-5 text-xs font-bold uppercase tracking-wide text-green-700">Imtihon navbatiga qo‘shildi</p>
          <h3 className="mt-1 text-2xl font-extrabold text-gray-900">{form.full_name} ro‘yxatga olindi</h3>
          <p className="mt-2 text-sm leading-6 text-gray-600">O‘quvchi imtihon navbatida. Examiner «Imtihon» sahifasida testni ochib beradi, o‘quvchi planshetda javob beradi.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {onExit && <button type="button" onClick={onExit} className={secondaryButton}><ArrowLeft size={16} /> O‘quvchilar ro‘yxati</button>}
            <button type="button" onClick={startOver} className={primaryButton}>Yangi o‘quvchini ro‘yxatga olish <ArrowRight size={16} /></button>
          </div>
        </section>
      )}
    </div>
  );
}

const REQUIRED_TEXT_FIELDS: [keyof StudentForm, string][] = [
  ["full_name", "ism-familiya"], ["phone1", "asosiy telefon"], ["phone2", "ikkinchi telefon"], ["birth_date", "tug‘ilgan sana"],
  ["district", "tuman"], ["mahalla", "mahalla"], ["street", "ko‘cha"], ["house_no", "uy raqami"],
  ["school", "o‘qish joyi"], ["grade", "sinf"], ["father_name", "otaning ismi"], ["father_job", "otaning kasbi"],
  ["father_phone", "ota telefoni"], ["mother_name", "onaning ismi"], ["mother_job", "onaning kasbi"], ["mother_phone", "ona telefoni"],
  ["medium", "ta’lim tili"], ["goal", "o‘qish maqsadi"], ["source", "manba"],
];

function getMissingFields(form: StudentForm) {
  const missing = REQUIRED_TEXT_FIELDS.filter(([key]) => !String(form[key] ?? "").trim()).map(([, label]) => label);
  if (!form.subjects.length) missing.push("kamida bitta fan");
  if (form.grade.trim() && !GRADE_OPTIONS.includes(form.grade)) missing.push("sinfni ro‘yxatdan tanlang");
  if (form.district.trim() && !KHOREZM_DISTRICTS.includes(form.district)) missing.push("tuman yoki shaharni ro‘yxatdan tanlang");
  for (const [key, label] of [
    ["phone1", "asosiy telefon"], ["phone2", "ikkinchi telefon"], ["father_phone", "ota telefoni"], ["mother_phone", "ona telefoni"],
  ] as const) {
    if (form[key].trim() && !isValidUzPhone(form[key])) missing.push(`${label} formati`);
  }
  if (!form.consent) missing.push("saqlashga rozilik");
  return missing;
}

function getUzbekNationalDigits(value: string) {
  let digits = value.replace(/\D/g, "");
  if ((value.trim().startsWith("+") || digits.length === 12) && digits.startsWith("998")) digits = digits.slice(3);
  else if (digits.length === 10 && digits.startsWith("0")) digits = digits.slice(1);
  return digits;
}

function formatUzPhone(value: string) {
  const digits = getUzbekNationalDigits(value);
  if (!digits) return "";
  const parts = [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 7), digits.slice(7, 9)].filter(Boolean);
  if (digits.length > 9) parts.push(digits.slice(9));
  return `+998 ${parts.join(" ")}`;
}

function isValidUzPhone(value: string) {
  return getUzbekNationalDigits(value).length === 9;
}

function getPhoneError(value: string) {
  return value.trim() && !isValidUzPhone(value) ? "Raqam +998 dan keyin 9 ta raqamdan iborat bo‘lishi kerak." : "";
}

function normalizeBirthDate(value: string) {
  const dateParts = value.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  if (dateParts) return `${dateParts[3]}-${dateParts[2]}-${dateParts[1]}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";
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

type FieldTag = { text: string; warn?: boolean };

function Field({ label, children, className = "", error, warning, tag, group }: { label: string; children: ReactNode; className?: string; error?: string; warning?: string; tag?: FieldTag; group?: boolean }) {
  const head = (
    <span className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-gray-700">
      {label}
      {tag && <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${tag.warn ? "bg-amber-100 text-amber-800" : "bg-green-50 text-green-700"}`}>{tag.text}</span>}
    </span>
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
