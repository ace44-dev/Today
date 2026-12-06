import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  AtSign,
  BookOpen,
  CheckCircle2,
  Clock3,
  Globe,
  GraduationCap,
  LogIn,
  MapPin,
  Menu,
  Phone,
  Search,
  Send,
  UserRound,
  Users,
  X,
} from "lucide-react";
import AboutSection from "./AboutSection";
import TeachersSection from "./TeachersSection";
import GallerySection from "./GallerySection";
import CountUp from "./components/CountUp";
import Reveal from "./components/Reveal";
import { assetUrl, getSiteInfo } from "./services/siteApi";
import { getCourses, getSchedules, submitApplication, type Schedule } from "./services/api";

/* ---------- Aloqa ma'lumotlari (bitta joyda) ---------- */
const DEFAULT_CONTACT = {
  phoneLabel: "+998 95 223 00 65",
  phoneHref: "tel:+998952230065",
  instagram: "https://www.instagram.com/today_talim_markazi/",
  telegram: "https://t.me/today_Lc",
  site: "https://testtoday.uz",
  logo: "/logo.png",
  address: "Xorazm viloyati",
  mapLink: "https://www.google.com/maps/search/?api=1&query=Urganch%2C+Xorazm+viloyati%2C+Uzbekistan",
};

/** Superadmin saytda o'zgartirgan aloqa ma'lumotlari; kiritilmaganlari uchun yuqoridagi standart qiymat. */
function useContact() {
  const [contact, setContact] = useState(DEFAULT_CONTACT);
  useEffect(() => {
    getSiteInfo()
      .then((info) =>
        setContact((current) => ({
          ...current,
          ...(info.phone ? { phoneLabel: info.phone, phoneHref: `tel:+${info.phone.replace(/\D/g, "")}` } : {}),
          ...(info.instagram ? { instagram: info.instagram } : {}),
          ...(info.telegram ? { telegram: info.telegram } : {}),
          ...(info.address ? { address: info.address } : {}),
          ...(info.mapLink ? { mapLink: info.mapLink } : {}),
          ...(info.logoUrl ? { logo: assetUrl(info.logoUrl) } : {}),
        })),
      )
      .catch(() => undefined);
  }, []);
  return contact;
}

/* ---------- Kurslar ---------- */
interface CourseCard {
  title: string;
  subtitle: string;
  category: string;
  duration: string;
  price?: string;
  image?: string;
}

const c = (title: string, subtitle: string, category: string, duration: string): CourseCard => ({
  title,
  subtitle,
  category,
  duration,
});

const subjectCourse = (title: string) =>
  c(title, `${title} fanidan bilimlarni mustahkamlash va imtihonlarga tayyorlanish.`, "Fanlar", "Guruhga qarab");

const FALLBACK_COURSES: CourseCard[] = [
  c("Grammar (foundation)", "Ingliz tili grammatikasini mustahkam asoslardan o‘rganish.", "Ingliz tili", "2 oy"),
  c("Beginner", "Ingliz tiliga ilk qadam: kundalik so‘zlar va sodda gaplar.", "Ingliz tili", "1 oy"),
  c("Elementary", "Asosiy grammatika, lug‘at va kundalik muloqot.", "Ingliz tili", "2 oy"),
  c("Pre-intermediate", "Muloqot va grammatikani keyingi bosqichga olib chiqish.", "Ingliz tili", "2 oy"),
  c("Grammar Lab (B1)", "B1 darajasi uchun chuqurlashtirilgan grammatika mashg‘ulotlari.", "Ingliz tili", "2,5 oy"),
  c("Speaking (for businessmen)", "Ishbilarmonlar uchun ingliz tilida samarali muloqot.", "Ingliz tili", "3 oy"),
  c("Pre CEFR / IELTS", "CEFR va IELTS imtihonlariga tayyorlov bosqichi.", "Imtihonlar", "2 oy"),
  c("IELTS", "Xalqaro IELTS imtihoni uchun kompleks tayyorgarlik.", "Imtihonlar", "5 oy"),
  c("CEFR", "CEFR darajalarini egallash va imtihonga tayyorlanish.", "Imtihonlar", "3 oy"),
  c("Milliy sertifikat", "Milliy sertifikat imtihoniga tayyorlov kursi.", "Imtihonlar", "3–5 oy"),
  c("Turk tili", "Turk tilida kundalik muloqot va til asoslari.", "Tillar", "3 oy"),
  c("Koreys tili", "Koreys tili va muloqot ko‘nikmalari.", "Tillar", "3–6 oy"),
  c("Nemis tili", "Nemis tilini bosqichma-bosqich o‘rganish.", "Tillar", "3–6 oy"),
  c("Rus tili (razgovor)", "Rus tilida kundalik suhbat va ravon gapirish amaliyoti.", "Tillar", "3 oy"),
  ...["Ona tili va adabiyot", "Matematika", "Biologiya", "Kimyo", "Tarix", "Huquq", "Rus tili"].map(subjectCourse),
  c("Oddiy kurs", "Umumiy o‘quv dasturi bo‘yicha ta’lim.", "Fanlar", "6 oy"),
  c("Ingliz tili · Kids", "2–4-sinf o‘quvchilari uchun ingliz tili.", "Kids", "9 oy"),
  c("Matematika · Kids", "2–4-sinf o‘quvchilari uchun matematika.", "Kids", "6 oy"),
  c("Rus tili · Kids", "2–4-sinf o‘quvchilari uchun rus tili.", "Kids", "6 oy"),
  c("Koreys tili · Kids", "2–4-sinf o‘quvchilari uchun koreys tili.", "Kids", "9 oy"),
  c("Matematika (PM)", "Prezident maktabiga kirish imtihoniga tayyorlov.", "Prezident maktabi", "5 oy"),
];

function formatDuration(weeks: number) {
  if (weeks < 8) return `${weeks} hafta`;
  const months = Math.round((weeks / 4.345) * 2) / 2;
  return `${String(months).replace(".", ",")} oy`;
}

const INITIAL_VISIBLE = 9;
const DAY_NAMES = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];
const todayIndex = () => (new Date().getDay() + 6) % 7; // 0 = dushanba

/* ---------- Boshqa ma'lumotlar ---------- */
const stats = [
  { value: 7, decimals: 0, suffix: " yil", label: "ta’lim sohasida tajriba" },
  { value: 9000, decimals: 0, suffix: "+", label: "o‘quvchi" },
  { value: 89.6, decimals: 1, suffix: "%", label: "test va sertifikat natijasi" },
  { value: 60, decimals: 0, suffix: " ga yaqin", label: "ustoz va xodimlar" },
];

const advantages = [
  { icon: GraduationCap, title: "Tajribali ustozlar", description: "Bilim va tajribaga asoslangan tushunarli darslar." },
  { icon: Users, title: "Qulay guruhlar", description: "O‘quvchilar bilan individual ishlashga e’tibor." },
  { icon: CheckCircle2, title: "Natijaga yo‘naltirilgan", description: "Bilimlarni muntazam tekshirish va rivojlanishni kuzatish." },
];

const steps = [
  ["Ariza qoldiring", "Formani to‘ldiring yoki bizga qo‘ng‘iroq qiling."],
  ["Bepul maslahat oling", "Menejer sizga mos kurs va darajani tanlashga yordam beradi."],
  ["Darsni boshlang", "Guruhga qo‘shiling va o‘rganishni bugunoq boshlang."],
];

const baseLinks: [string, string][] = [
  ["Kurslar", "#courses"],
  ["Ustozlar", "#teachers"],
  ["Biz haqimizda", "#about"],
  ["Aloqa", "#application"],
];

const marqueeItems = [
  "IELTS",
  "CEFR",
  "Milliy sertifikat",
  "Ingliz tili",
  "Matematika",
  "Kimyo",
  "Biologiya",
  "Turk tili",
  "Koreys tili",
  "Nemis tili",
  "Prezident maktabi",
  "Kids",
];

const label = "text-[11px] font-extrabold uppercase tracking-[0.24em] text-moss";
const labelOnDark = "text-[11px] font-extrabold uppercase tracking-[0.24em] text-lime";
const fieldIcon = "pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-moss";
const inputClass =
  "w-full rounded-2xl border border-line bg-paper py-3.5 pl-12 pr-4 text-[15px] font-medium text-ink outline-none transition placeholder:text-ink/35 focus:border-moss focus:ring-4 focus:ring-moss/10";

const CATEGORY_LABELS: Record<string, string> = {
  language: "Tillar",
  languages: "Tillar",
  science: "Fanlar",
  "exam-preparation": "Imtihonlar",
  exams: "Imtihonlar",
  it: "IT",
  kids: "Kids",
};

function formatCategory(value: string) {
  const key = value.trim().toLowerCase();
  return CATEGORY_LABELS[key] ?? value.charAt(0).toUpperCase() + value.slice(1);
}

function normalizePhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith("998")) return `+${digits}`;
  return null;
}

function HomePage() {
  const CONTACT = useContact();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [courses, setCourses] = useState<CourseCard[]>(FALLBACK_COURSES);
  const [activeTab, setActiveTab] = useState("Hammasi");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [day, setDay] = useState(todayIndex());
  const scheduleRef = useRef<HTMLElement | null>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [course, setCourse] = useState(FALLBACK_COURSES[0].title);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  /* Kurslarni serverdan olish; server ishlamasa — tayyor ro‘yxat qoladi */
  useEffect(() => {
    let cancelled = false;
    getCourses()
      .then((list) => {
        if (cancelled || !Array.isArray(list) || list.length === 0) return;
        const mapped = list.map<CourseCard>((item) => {
          const price = Number(item.price);
          return {
            title: item.title,
            subtitle: item.description,
            category: item.category || "Boshqa",
            duration: formatDuration(item.durationWeeks),
            price: price > 0 ? `${price.toLocaleString("uz-UZ")} so‘m` : undefined,
            image: item.imageUrl ? assetUrl(item.imageUrl) : undefined,
          };
        });
        setCourses(mapped);
        setCourse((current) => (mapped.some((m) => m.title === current) ? current : mapped[0].title));
      })
      .catch(() => {
        /* server ulanmagan — FALLBACK_COURSES ishlatiladi */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getSchedules()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setSchedules(list);
      })
      .catch(() => {
        /* jadval bo‘limi shunchaki ko‘rinmaydi */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  /* Sahifa scroll qilinganda (jadval ko‘rinib turganda) kun keyingisiga o‘tadi */
  useEffect(() => {
    const section = scheduleRef.current;
    if (!section) return;

    let visible = false;
    let accumulated = 0;
    let touchStartY = 0;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        accumulated = 0;
      },
      { threshold: 0.4 },
    );
    observer.observe(section);

    const step = (delta: number) => {
      if (!visible || Math.abs(delta) < 0.5) return;
      if ((accumulated > 0 && delta < 0) || (accumulated < 0 && delta > 0)) accumulated = 0;
      accumulated += delta;
      if (Math.abs(accumulated) < 320) return;
      accumulated = 0;
      setDay((current) =>
        Math.min(DAY_NAMES.length - 1, Math.max(0, current + (delta > 0 ? 1 : -1))),
      );
    };

    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
      step(event.deltaY);
    };
    const onTouchStart = (event: TouchEvent) => {
      touchStartY = event.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY ?? touchStartY;
      step(touchStartY - y);
      touchStartY = y;
    };

    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
    };
  }, [schedules.length]);

  const daySchedule = schedules.filter((s) => s.dayOfWeek === day + 1);

  const links = useMemo(() => {
    const list = [...baseLinks];
    if (schedules.length > 0) list.splice(3, 0, ["Jadval", "#schedule"]);
    return list;
  }, [schedules.length]);

  const tabs = useMemo(
    () => ["Hammasi", ...Array.from(new Set(courses.map((x) => formatCategory(x.category))))],
    [courses],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return courses.filter(
      (x) =>
        (activeTab === "Hammasi" || formatCategory(x.category) === activeTab) &&
        (!q || x.title.toLowerCase().includes(q) || x.subtitle.toLowerCase().includes(q)),
    );
  }, [courses, activeTab, query]);

  const searching = query.trim() !== "" || activeTab !== "Hammasi";
  const visible = showAll || searching ? filtered : filtered.slice(0, INITIAL_VISIBLE);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setSubmitError("Telefon raqamini to‘g‘ri kiriting, masalan: +998 90 123 45 67");
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    try {
      await submitApplication({ fullName: fullName.trim(), phone: normalized, course });
      setSubmitted(true);
      setFullName("");
      setPhone("");
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Ariza yuborilmadi. Qayta urinib ko‘ring.");
    } finally {
      setSubmitting(false);
    }
  }

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="public-site grain relative min-h-screen overflow-x-clip bg-paper text-ink">
      {/* ---------- Navigatsiya ---------- */}
      <header className="fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-6 sm:pt-4">
        <div
          className={`mx-auto flex h-[66px] max-w-[1320px] items-center justify-between gap-2 rounded-full border border-white/10 bg-ink/95 pl-3 pr-2.5 text-cream backdrop-blur-xl transition-shadow duration-300 sm:gap-4 sm:pl-5 sm:pr-3 ${
            scrolled || menuOpen
              ? "shadow-[0_28px_60px_-28px_rgba(7,39,26,0.95)]"
              : "shadow-[0_18px_44px_-30px_rgba(7,39,26,0.85)]"
          }`}
        >
          <a href="#home" className="flex shrink-0 items-center gap-3" onClick={closeMenu}>
            <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-cream">
              <img
                src={CONTACT.logo}
                alt="Today Ta'lim Markazi logotipi"
                className="h-full w-full scale-[1.55] object-cover"
              />
            </span>
            <span className="leading-none">
              <span className="block font-display text-[15px] font-bold tracking-tight">TODAY</span>
              <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.28em] text-lime/80">
                Ta’lim markazi
              </span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Asosiy menyu">
            {links.map(([text, href]) => (
              <a
                key={href}
                href={href}
                className="rounded-full px-4 py-2.5 text-[13px] font-semibold text-cream/75 transition-colors hover:bg-white/10 hover:text-cream"
              >
                {text}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              aria-label="Kurslarni qidirish"
              title="Kurs qidirish"
              onClick={() => {
                document.getElementById("courses")?.scrollIntoView({ behavior: "smooth" });
                window.setTimeout(
                  () => document.getElementById("course-search")?.focus({ preventScroll: true }),
                  700,
                );
              }}
              className="hidden h-10 w-10 place-items-center rounded-full text-cream/70 transition-colors hover:bg-white/10 hover:text-lime lg:grid"
            >
              <Search size={18} />
            </button>
            <a
              href="/login"
              aria-label="Admin panel"
              title="Admin panel"
              className="hidden h-10 w-10 place-items-center rounded-full text-cream/70 transition-colors hover:bg-white/10 hover:text-lime md:grid"
            >
              <LogIn size={18} />
            </a>
            <a
              href={CONTACT.phoneHref}
              aria-label={`Qo‘ng‘iroq qilish: ${CONTACT.phoneLabel}`}
              title={CONTACT.phoneLabel}
              className="grid h-10 w-10 place-items-center rounded-xl bg-moss text-cream transition-colors hover:bg-lime hover:text-forest"
            >
              <Phone size={17} />
            </a>
            <a
              href="#application"
              className="group hidden items-center gap-2 rounded-full bg-gradient-to-r from-lime via-[#d4f68b] to-[#a6e94f] px-5 py-3 text-[10px] font-extrabold uppercase tracking-[0.13em] text-forest shadow-[0_12px_26px_-16px_rgba(201,242,110,0.9)] transition-transform hover:-translate-y-0.5 sm:inline-flex"
            >
              Kursga yozilish
              <ArrowUpRight
                size={14}
                className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
            <button
              type="button"
              aria-label={menuOpen ? "Menyuni yopish" : "Menyuni ochish"}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
              className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-cream transition-colors hover:bg-white/15 lg:hidden"
            >
              {menuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobil menyu */}
      {menuOpen && (
        <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ink px-6 pb-10 pt-28 text-cream lg:hidden">
          <nav className="flex flex-col" aria-label="Mobil menyu">
            {links.map(([text, href]) => (
              <a
                key={href}
                href={href}
                onClick={closeMenu}
                className="flex items-center gap-4 border-b border-cream/10 py-5 font-display text-2xl font-bold"
              >
                {text}
                <ArrowUpRight className="ml-auto text-cream/40" size={18} />
              </a>
            ))}
          </nav>
          <div className="mt-auto space-y-3.5 pt-10">
            <a href={CONTACT.phoneHref} className="flex items-center gap-3 text-sm font-semibold">
              <Phone size={16} className="text-lime" /> {CONTACT.phoneLabel}
            </a>
            <a
              href="/login"
              className="flex items-center justify-center gap-2 rounded-full border border-cream/25 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-cream/80 transition-colors hover:border-lime hover:text-lime"
            >
              <LogIn size={14} /> Admin panel
            </a>
            <a
              href="#application"
              onClick={closeMenu}
              className="flex items-center justify-center gap-2 rounded-full bg-lime py-4 text-[11px] font-bold uppercase tracking-[0.16em] text-forest"
            >
              Kursga yozilish <ArrowRight size={15} />
            </a>
          </div>
        </div>
      )}

      <main>
        {/* ---------- Hero ---------- */}
        <section id="home" className="relative overflow-hidden pt-32 sm:pt-36">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-32 right-[-12%] h-[420px] w-[420px] rounded-full bg-moss/10 blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -left-32 top-64 h-[380px] w-[380px] rounded-full bg-lime/25 blur-3xl"
          />

          <div className="relative mx-auto max-w-[1400px] px-5 sm:px-8">
            <div className="grid items-center gap-12 pt-4 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10 lg:pt-8">
              <div>
                <p
                  className="rise inline-flex items-center gap-2.5 rounded-full border border-line bg-cream px-4 py-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-forest"
                  style={{ animationDelay: "60ms" }}
                >
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-moss opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-moss" />
                  </span>
                  Yangi guruhlarga qabul ochiq
                </p>

                <h1
                  className="rise mt-6 font-display text-[clamp(2.3rem,7.2vw,5.8rem)] font-bold leading-[0.98] tracking-[-0.035em] break-words"
                  style={{ animationDelay: "140ms" }}
                >
                  Bilim sari
                  <br />
                  qadamni <span className="font-serif font-normal italic text-moss">bugun</span>
                  <br />
                  boshlang<span className="text-moss">.</span>
                </h1>

                <p
                  className="rise mt-7 max-w-md text-[15px] leading-8 text-ink/60"
                  style={{ animationDelay: "220ms" }}
                >
                  Today Ta’lim Markazi bilan xorijiy tillar va fanlarni o‘rganing, imtihonlarga tayyorlaning va
                  maqsadlaringiz sari ishonch bilan yuring.
                </p>

                <div className="rise mt-9 flex flex-wrap items-center gap-3" style={{ animationDelay: "300ms" }}>
                  <a
                    href="#courses"
                    className="group inline-flex items-center gap-3 rounded-full bg-moss px-7 py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-cream shadow-[0_20px_40px_-24px_rgba(22,163,74,0.9)] transition-colors hover:bg-forest"
                  >
                    Kurslarni ko‘rish
                    <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
                  </a>
                  <a
                    href="#application"
                    className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-cream px-7 py-4 text-[12px] font-bold uppercase tracking-[0.14em] text-forest transition-colors hover:border-moss hover:bg-mint"
                  >
                    Bepul maslahat
                  </a>
                </div>

                <div className="rise mt-7 flex items-center gap-2 text-xs text-ink/50" style={{ animationDelay: "360ms" }}>
                  <CheckCircle2 size={15} className="text-moss" />
                  Mos kurs va darajani tanlashda yordam beramiz
                </div>
              </div>

              <div
                className="rise relative mx-auto w-full max-w-[460px] lg:mx-0 lg:justify-self-end"
                style={{ animationDelay: "240ms" }}
              >
                <span className="absolute -left-4 top-10 z-10 hidden rounded-full bg-lime px-4 py-2 font-display text-[9px] font-bold uppercase tracking-[0.18em] text-forest sm:block">
                  Today · 2019
                </span>

                <div className="rotate-[-1.5deg] rounded-[2rem] border border-ink/15 bg-cream p-2.5 shadow-[0_36px_90px_-45px_rgba(7,39,26,0.5)] transition-transform duration-500 hover:rotate-0">
                  <div className="relative overflow-hidden rounded-[1.55rem] bg-ink">
                    <video
                      className="aspect-[4/5] w-full object-cover opacity-90"
                      src="/videos/today-talim.mp4"
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="metadata"
                    >
                      Brauzeringiz videoni qo‘llab-quvvatlamaydi.
                    </video>
                    <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between p-5 text-[9px] font-bold uppercase tracking-[0.22em] text-paper/80">
                      <span>Reel — 01</span>
                      <span>Today</span>
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/30 to-transparent p-5 pt-20 text-paper">
                      <p className="font-display text-lg font-semibold leading-tight">Yurakdan o‘qitamiz</p>
                      <p className="mt-1 text-[11px] text-paper/70">Fanlar va xorijiy tillar</p>
                    </div>
                  </div>
                </div>

                <div className="float-soft absolute -bottom-6 right-3 rounded-2xl border border-line bg-cream px-5 py-4 shadow-[0_24px_50px_-30px_rgba(7,39,26,0.45)]">
                  <p className="font-display text-2xl font-bold leading-none text-forest">
                    <CountUp value={9000} suffix="+" />
                  </p>
                  <p className="mt-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-ink/45">O‘quvchi</p>
                </div>
              </div>
            </div>

            <dl className="mt-20 grid grid-cols-2 gap-y-8 border-t border-line pt-8 lg:grid-cols-4 lg:gap-y-0">
              {stats.map(({ value, decimals, suffix, label: text }, index) => (
                <Reveal key={text} delay={index * 70} className={index === 0 ? "" : "lg:border-l lg:border-line lg:pl-8"}>
                  <dt className="font-display text-[clamp(1.55rem,2.6vw,2.6rem)] font-bold leading-none tracking-tight text-forest">
                    <CountUp value={value} decimals={decimals} suffix={suffix} />
                  </dt>
                  <dd className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.16em] text-ink/45">{text}</dd>
                </Reveal>
              ))}
            </dl>
          </div>

          {/* Marquee */}
          <div className="mt-14 border-y border-forest/20 bg-moss py-3.5 text-cream">
            <div className="marquee">
              <div className="marquee-track items-center">
                {[0, 1].map((copy) => (
                  <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1}>
                    {marqueeItems.map((item) => (
                      <span
                        key={`${copy}-${item}`}
                        className="flex items-center gap-6 px-6 font-display text-[12px] font-semibold uppercase tracking-[0.2em]"
                      >
                        {item}
                        <span className="text-lime">✦</span>
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ---------- Kurslar ---------- */}
        <section id="courses" className="scroll-mt-24 bg-cream px-5 py-24 sm:px-8 sm:py-32">
          <div className="mx-auto max-w-[1400px]">
            <Reveal className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
              <div>
                <p className={label}>Kurslar</p>
                <h2 className="mt-4 font-display break-words text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight">
                  Maqsadingizga mos{" "}
                  <span className="font-serif font-normal italic text-moss">yo‘nalish</span>
                </h2>
              </div>
              <p className="max-w-md text-sm leading-7 text-ink/55 lg:justify-self-end">
                Yo‘nalishni tanlang yoki kurs nomini qidiring — o‘rganishni bugunoq boshlang. Har bir kurs amaliy
                natijaga yo‘naltirilgan.
              </p>
            </Reveal>

            <div className="mt-10 flex flex-col gap-5 border-b border-line pb-5 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Kurs yo‘nalishlari">
                {tabs.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab}
                    onClick={() => setActiveTab(tab)}
                    className={`rounded-full border px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition ${
                      activeTab === tab
                        ? "border-moss bg-moss text-cream shadow-[0_10px_24px_-16px_rgba(22,163,74,0.9)]"
                        : "border-line bg-paper text-ink/55 hover:border-moss/50 hover:text-forest"
                    }`}
                  >
                    {formatCategory(tab)}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 rounded-full border border-line bg-paper px-4 py-2.5 transition focus-within:border-moss focus-within:ring-4 focus-within:ring-moss/10 md:w-72">
                <span className="sr-only">Kurs qidirish</span>
                <Search size={16} className="shrink-0 text-moss" />
                <input
                  id="course-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Kurs qidirish"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-ink/35"
                />
              </label>
            </div>

            <div className="mt-5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
              <span>{filtered.length} ta kurs topildi</span>
              {searching && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveTab("Hammasi");
                  }}
                  className="inline-flex items-center gap-1.5 text-moss hover:text-forest"
                >
                  Filtrni tozalash <X size={13} />
                </button>
              )}
            </div>

            {visible.length === 0 ? (
              <div className="mt-8 rounded-[1.5rem] border border-dashed border-line bg-paper px-6 py-16 text-center">
                <p className="font-display text-xl font-semibold">“{query}” bo‘yicha kurs topilmadi</p>
                <p className="mt-3 text-sm text-ink/55">
                  Boshqa nom bilan qidiring yoki{" "}
                  <a href="#application" className="font-semibold text-moss underline underline-offset-4">
                    ariza qoldiring
                  </a>{" "}
                  — biz yordam beramiz.
                </p>
              </div>
            ) : (
              <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((item, index) => (
                  <Reveal key={`${item.title}-${index}`} delay={(index % 3) * 70} className="h-full">
                    <article className="group flex h-full flex-col rounded-[1.6rem] border border-line bg-paper p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-moss hover:bg-moss hover:text-cream hover:shadow-[0_34px_60px_-32px_rgba(22,163,74,0.6)]">
                      {item.image && (
                        <img src={item.image} alt="" loading="lazy" className="-mx-6 -mt-6 mb-5 h-40 w-[calc(100%+3rem)] max-w-none rounded-t-[1.6rem] object-cover" />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full bg-mint px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-forest transition-colors group-hover:bg-cream/15 group-hover:text-cream">
                          {formatCategory(item.category)}
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-ink/50 transition-colors group-hover:border-cream/25 group-hover:text-cream/75">
                          <Clock3 size={11} />
                          {item.duration}
                        </span>
                      </div>

                      <h3 className="mt-7 font-display text-[21px] font-semibold leading-tight tracking-tight">
                        {item.title}
                      </h3>
                      <p className="mt-3 flex-1 text-[13px] leading-6 text-ink/55 transition-colors group-hover:text-cream/70">
                        {item.subtitle}
                      </p>

                      <div className="mt-6 flex items-end justify-between gap-3 border-t border-line pt-4 transition-colors group-hover:border-cream/20">
                        <div className="min-w-0">
                          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-ink/40 transition-colors group-hover:text-cream/50">
                            Narx
                          </p>
                          <p className="mt-1 text-sm font-bold">{item.price ?? "So‘rov bo‘yicha"}</p>
                        </div>
                        <a
                          href="#application"
                          onClick={() => setCourse(item.title)}
                          aria-label={`${item.title} kursiga yozilish`}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-cream text-forest transition-colors group-hover:border-transparent group-hover:bg-lime"
                        >
                          <ArrowUpRight size={17} />
                        </a>
                      </div>
                    </article>
                  </Reveal>
                ))}
              </div>
            )}

            {!searching && filtered.length > INITIAL_VISIBLE && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowAll(!showAll)}
                  className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] transition hover:border-moss hover:bg-moss hover:text-cream"
                >
                  {showAll ? "Kamroq ko‘rsatish" : `Barcha kurslar (${filtered.length})`}
                  <ArrowRight size={14} className={showAll ? "-rotate-90" : "rotate-90"} />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* ---------- Afzalliklar ---------- */}
        <section className="relative overflow-hidden bg-forest px-5 py-24 text-cream sm:px-8 sm:py-32">
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 top-1/3 h-[380px] w-[380px] rounded-full bg-moss/25 blur-3xl"
          />
          <div className="relative mx-auto max-w-[1400px]">
            <Reveal className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
              <div>
                <p className={labelOnDark}>Nima uchun biz</p>
                <h2 className="mt-4 font-display break-words text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight">
                  Ta’lim — kelajakka{" "}
                  <span className="font-serif font-normal italic text-lime">kiritilgan</span> sarmoya.
                </h2>
              </div>
              <p className="max-w-sm text-sm leading-7 text-cream/60 lg:justify-self-end">
                Biz bilim olish jarayonini tushunarli, maqsadli va qulay qilishga intilamiz — har bir o‘quvchi
                uchun alohida e’tibor bilan.
              </p>
            </Reveal>

            <div className="mt-12 grid gap-4 md:grid-cols-3">
              {advantages.map(({ icon: Icon, title, description }, index) => (
                <Reveal key={title} delay={index * 80} className="h-full">
                  <article className="group flex h-full flex-col rounded-[1.6rem] border border-cream/10 bg-white/[0.06] p-7 transition-all duration-300 hover:-translate-y-1 hover:border-lime/40 hover:bg-white/10">
                    <span className="grid h-12 w-12 place-items-center rounded-2xl bg-lime/15 text-lime transition-colors group-hover:bg-lime group-hover:text-forest">
                      <Icon size={22} />
                    </span>
                    <h3 className="mt-6 font-display text-xl font-semibold">{title}</h3>
                    <p className="mt-2.5 text-[13px] leading-6 text-cream/60">{description}</p>
                    <span className="mt-auto inline-flex items-center gap-1.5 pt-8 text-[10px] font-bold uppercase tracking-[0.18em] text-lime/70 transition-colors group-hover:text-lime">
                      Today
                      <ArrowUpRight size={13} className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </span>
                  </article>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Biz haqimizda ---------- */}
        <AboutSection />

        {/* ---------- O‘qituvchilar ---------- */}
        <TeachersSection />
        <GallerySection />

        {/* ---------- Dars jadvali ---------- */}
        {schedules.length > 0 && (
          <section
            ref={scheduleRef}
            id="schedule"
            className="scroll-mt-24 border-y border-line bg-mint/50 px-5 py-24 sm:px-8 sm:py-28"
          >
            <div className="mx-auto max-w-[1400px]">
              <Reveal className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
                <div>
                  <p className={label}>Dars jadvali</p>
                  <h2 className="mt-4 font-display break-words text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight">
                    Hafta bo‘ylab{" "}
                    <span className="font-serif font-normal italic text-moss">qulay</span> jadval.
                  </h2>
                </div>
                <p className="max-w-md text-sm leading-7 text-ink/55 lg:justify-self-end">
                  Sahifani scroll qiling — jadval keyingi kunga o‘tadi. Kerakli kunni ro‘yxatdan ham
                  tanlashingiz mumkin.
                </p>
              </Reveal>

              <div className="mt-12 grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
                <Reveal className="h-full">
                  <div className="flex h-full flex-col rounded-[1.5rem] border border-line bg-cream p-2.5">
                    {DAY_NAMES.map((name, index) => {
                      const count = schedules.filter((s) => s.dayOfWeek === index + 1).length;
                      const active = day === index;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setDay(index)}
                          aria-pressed={active}
                          className={`flex w-full items-center justify-between gap-4 rounded-xl px-4 py-3.5 text-left transition-colors ${
                            active ? "bg-mint text-forest" : "text-ink/55 hover:bg-paper hover:text-forest"
                          }`}
                        >
                          <span
                            className={`font-display text-lg sm:text-xl ${active ? "font-semibold" : "font-medium"}`}
                          >
                            {name}
                          </span>
                          <span className="flex items-center gap-2.5">
                            {index === todayIndex() && (
                              <span className="rounded-full bg-lime px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-forest">
                                Bugun
                              </span>
                            )}
                            <span className="text-[11px] font-semibold text-ink/40">
                              {count ? `${count} ta dars` : "—"}
                            </span>
                            <ArrowRight
                              size={16}
                              className={`transition-transform ${active ? "translate-x-1 text-moss" : "text-ink/25"}`}
                            />
                          </span>
                        </button>
                      );
                    })}

                    <div className="mt-auto flex items-center gap-2.5 border-t border-line px-4 pb-3 pt-4 text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">
                      <ArrowRight size={13} className="shrink-0 rotate-90 text-moss" />
                      Sahifani scroll qiling — kun o‘zgaradi
                    </div>
                  </div>
                </Reveal>

                <Reveal delay={90} className="h-full">
                  <div
                    key={day}
                    className="rise flex h-full flex-col rounded-[1.75rem] border border-line bg-cream p-6 shadow-[0_24px_50px_-44px_rgba(7,39,26,0.6)] sm:p-8"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-moss">Kun jadvali</p>
                        <h3 className="mt-2 flex flex-wrap items-center gap-3 font-display text-2xl font-semibold">
                          {DAY_NAMES[day]}
                          {day === todayIndex() && (
                            <span className="rounded-full bg-lime px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-forest">
                              Bugun
                            </span>
                          )}
                        </h3>
                      </div>
                      <span className="rounded-full bg-mint px-3.5 py-1.5 font-display text-xs font-bold text-forest">
                        {String(daySchedule.length).padStart(2, "0")} ta dars
                      </span>
                    </div>

                    {daySchedule.length === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center py-14 text-center">
                        <span className="grid h-12 w-12 place-items-center rounded-full bg-mint text-moss">
                          <Clock3 size={20} />
                        </span>
                        <p className="mt-4 font-display text-lg font-semibold">Bu kunga darslar belgilanmagan</p>
                        <p className="mt-2 max-w-xs text-[13px] leading-6 text-ink/45">
                          Boshqa kunni tanlang yoki mos vaqt uchun biz bilan bog‘laning.
                        </p>
                      </div>
                    ) : (
                      <ul className="divide-y divide-line">
                        {daySchedule.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-5">
                            <p className="font-display text-xl font-bold text-forest sm:text-2xl">
                              {item.startTime}
                              <span className="mx-1 text-ink/25">–</span>
                              {item.endTime}
                            </p>
                            <p className="flex-1 text-sm font-semibold">{item.courseTitle}</p>
                            {item.room && (
                              <span className="rounded-full bg-mint px-3 py-1 text-[10px] font-semibold text-forest">
                                {item.room}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Reveal>
              </div>
            </div>
          </section>
        )}

        {/* ---------- Jarayon ---------- */}
        <section className="px-5 py-24 sm:px-8 sm:py-28">
          <div className="mx-auto max-w-[1400px]">
            <Reveal>
              <p className={label}>Jarayon</p>
              <h2 className="mt-4 max-w-2xl font-display break-words text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight">
                Uch qadamda <span className="font-serif font-normal italic text-moss">boshlang</span>
              </h2>
            </Reveal>

            <div className="mt-12 grid border-t border-line md:grid-cols-3">
              {steps.map(([title, text], index) => (
                <Reveal key={title} delay={index * 90}>
                  <div className="h-full border-b border-line py-8 md:border-b-0 md:border-r md:px-8 md:first:pl-0 md:last:border-r-0 md:last:pr-0">
                    <span
                      className="font-display text-5xl font-bold leading-none text-transparent"
                      style={{ WebkitTextStroke: "1.5px rgba(22,163,74,0.5)" }}
                    >
                      0{index + 1}
                    </span>
                    <h3 className="mt-5 font-display text-xl font-semibold">{title}</h3>
                    <p className="mt-2 max-w-xs text-[13px] leading-6 text-ink/55">{text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Ariza formasi ---------- */}
        <section id="application" className="relative scroll-mt-24 overflow-hidden bg-forest px-5 py-24 text-cream sm:px-8 sm:py-32">
          <div
            aria-hidden
            className="pointer-events-none absolute -left-40 top-10 h-[460px] w-[460px] rounded-full bg-moss/20 blur-3xl"
          />
          <div className="relative mx-auto grid max-w-[1400px] gap-14 lg:grid-cols-[1fr_0.95fr] lg:gap-20">
            <Reveal>
              <p className={labelOnDark}>Ariza</p>
              <h2 className="mt-4 font-display break-words text-[clamp(1.75rem,4.6vw,3.7rem)] font-bold leading-[1.02] tracking-tight">
                Kursga yozilish uchun{" "}
                <span className="pr-2.5 font-serif font-normal italic text-lime">ariza</span>
                {" "}qoldiring.
              </h2>
              <p className="mt-6 max-w-md text-[15px] leading-8 text-cream/60">
                Ism, telefon raqam va kursni tanlang — markaz xodimi tez orada siz bilan bog‘lanadi. Bu bepul
                va bir daqiqadan ko‘p vaqt olmaydi.
              </p>

              <ul className="mt-8 grid gap-3">
                {["Bepul maslahat va daraja aniqlash", "Sizga mos guruh va vaqt tanlash", "Birinchi darsga taklif"].map(
                  (item) => (
                    <li key={item} className="flex items-center gap-3 text-sm text-cream/75">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-lime/15 text-lime">
                        <CheckCircle2 size={14} />
                      </span>
                      {item}
                    </li>
                  ),
                )}
              </ul>
            </Reveal>

            <Reveal delay={120}>
              <div className="rounded-[2rem] border border-cream/15 bg-cream p-6 text-ink shadow-[0_50px_90px_-50px_rgba(0,0,0,0.55)] sm:p-9">
                {submitted ? (
                  <div className="py-12 text-center" role="status">
                    <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-moss text-cream shadow-[0_20px_40px_-24px_rgba(22,163,74,0.9)]">
                      <CheckCircle2 size={30} />
                    </div>
                    <h3 className="mt-6 font-display text-2xl font-bold">Arizangiz yuborildi!</h3>
                    <p className="mx-auto mt-3 max-w-xs text-sm leading-7 text-ink/55">
                      Ma’lumotlaringiz qabul qilindi. Markaz xodimi siz bilan bog‘lanadi.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="mt-8 inline-flex items-center gap-2 rounded-full border border-line px-6 py-3 text-[11px] font-bold uppercase tracking-[0.14em] transition hover:border-moss hover:text-forest"
                    >
                      Yangi ariza <ArrowRight size={14} />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between border-b border-line pb-5">
                      <div>
                        <h3 className="font-display text-xl font-semibold">Ariza qoldirish</h3>
                        <p className="mt-1 text-xs text-ink/45">Maydonlarni to‘ldiring — biz bog‘lanamiz.</p>
                      </div>
                      <span className="rounded-full bg-lime px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.14em] text-forest">
                        Bepul
                      </span>
                    </div>

                    <form onSubmit={handleSubmit} className="mt-6 space-y-5">
                      {submitError && (
                        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                          {submitError}
                        </p>
                      )}

                      <div className="grid gap-5 sm:grid-cols-2">
                        <div>
                          <label htmlFor="fullName" className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-forest/60">
                            Ism va familiya
                          </label>
                          <div className="relative">
                            <UserRound size={17} className={fieldIcon} />
                            <input
                              id="fullName"
                              name="fullName"
                              type="text"
                              autoComplete="name"
                              required
                              minLength={3}
                              maxLength={100}
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="Ismingiz"
                              className={inputClass}
                            />
                          </div>
                        </div>

                        <div>
                          <label htmlFor="phone" className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-forest/60">
                            Telefon raqami
                          </label>
                          <div className="relative">
                            <Phone size={17} className={fieldIcon} />
                            <input
                              id="phone"
                              name="phone"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel"
                              required
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="+998 90 123 45 67"
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="course" className="mb-2 block text-[10px] font-extrabold uppercase tracking-[0.16em] text-forest/60">
                          Kursni tanlang
                        </label>
                        <div className="relative">
                          <BookOpen size={17} className={fieldIcon} />
                          <select
                            id="course"
                            name="course"
                            value={course}
                            onChange={(e) => setCourse(e.target.value)}
                            className={`${inputClass} cursor-pointer appearance-none pr-10`}
                          >
                            {courses.map((item, index) => (
                              <option key={`${item.title}-${index}`} value={item.title}>
                                {item.title}
                              </option>
                            ))}
                          </select>
                          <ArrowRight
                            size={16}
                            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rotate-90 text-ink/35"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={submitting}
                        className="group flex w-full items-center justify-center gap-2 rounded-2xl bg-moss py-4 text-[11px] font-bold uppercase tracking-[0.16em] text-cream shadow-[0_20px_40px_-24px_rgba(22,163,74,0.9)] transition-colors hover:bg-forest disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {submitting ? "Yuborilmoqda…" : "Ariza yuborish"}
                        <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" />
                      </button>

                      <p className="text-center text-[11px] leading-5 text-ink/40">
                        Ma’lumotlaringiz faqat bog‘lanish uchun ishlatiladi.
                      </p>
                    </form>
                  </>
                )}
              </div>
            </Reveal>
          </div>

          <Reveal className="relative mx-auto mt-16 max-w-[1400px] border-t border-cream/10 pt-8">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <p className={labelOnDark}>Bog‘lanish</p>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cream/35">
                Telefon · Manzil · Ijtimoiy tarmoqlar
              </p>
            </div>

            <div id="contact" className="mt-5 grid scroll-mt-28 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <a
                href={CONTACT.phoneHref}
                className="group flex items-center justify-between gap-4 rounded-2xl border border-cream/10 bg-white/[0.06] p-4 transition-colors hover:border-lime/40 hover:bg-white/10"
              >
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-lime">
                    <Phone size={17} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-cream/40">Telefon</span>
                    <span className="mt-1 block truncate text-[14px] font-semibold">{CONTACT.phoneLabel}</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-cream/25 transition-colors group-hover:text-lime" />
              </a>

              <a
                href={CONTACT.mapLink}
                target="_blank"
                rel="noreferrer"
                title="Xaritada ochish"
                className="group flex items-center justify-between gap-4 rounded-2xl border border-cream/10 bg-white/[0.06] p-4 transition-colors hover:border-lime/40 hover:bg-white/10"
              >
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-lime">
                    <MapPin size={17} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-cream/40">Manzil</span>
                    <span className="mt-1 block truncate text-[14px] font-semibold">{CONTACT.address}</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-cream/25 transition-colors group-hover:text-lime" />
              </a>

              <a
                href={CONTACT.instagram}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-between gap-4 rounded-2xl border border-cream/10 bg-white/[0.06] p-4 transition-colors hover:border-lime/40 hover:bg-white/10"
              >
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-lime">
                    <AtSign size={17} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-cream/40">Instagram</span>
                    <span className="mt-1 block truncate text-[14px] font-semibold">@today_talim_markazi</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-cream/25 transition-colors group-hover:text-lime" />
              </a>

              <a
                href={CONTACT.telegram}
                target="_blank"
                rel="noreferrer"
                className="group flex items-center justify-between gap-4 rounded-2xl border border-cream/10 bg-white/[0.06] p-4 transition-colors hover:border-lime/40 hover:bg-white/10"
              >
                <span className="flex min-w-0 items-center gap-3.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10 text-lime">
                    <Send size={17} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-cream/40">Telegram</span>
                    <span className="mt-1 block truncate text-[14px] font-semibold">@today_Lc</span>
                  </span>
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-cream/25 transition-colors group-hover:text-lime" />
              </a>
            </div>
          </Reveal>
        </section>
      </main>

      {/* ---------- Footer ---------- */}
      <footer className="border-t border-cream/10 bg-forest px-5 pb-32 pt-20 text-cream sm:px-8 md:pb-10">
        <Reveal className="mx-auto max-w-[1400px]">
          <div className="grid gap-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-10">
            <div>
              <p className="font-display text-[clamp(2.8rem,9vw,7.5rem)] font-bold leading-none tracking-[-0.04em]">
                TODAY<span className="text-lime">.</span>
              </p>
              <p className="mt-4 max-w-sm text-[15px] leading-7 text-cream/60">
                Ta’lim markazi — yurakdan o‘qitamiz. Fanlar va xorijiy tillar bo‘yicha bilim sari birga.
              </p>
              <a
                href="#application"
                className="mt-7 inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 text-[11px] font-bold uppercase tracking-[0.14em] text-forest transition-colors hover:bg-cream"
              >
                Kursga yozilish <ArrowUpRight size={15} />
              </a>
            </div>

            <div className="grid grid-cols-2 gap-10 sm:gap-16">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-lime/80">Navigatsiya</p>
                <div className="mt-5 grid gap-3.5">
                  {links.map(([text, href]) => (
                    <a key={href} href={href} className="text-[15px] font-medium text-cream/75 transition-colors hover:text-lime">
                      {text}
                    </a>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-lime/80">Aloqa</p>
                <div className="mt-5 grid gap-3.5 text-[15px] font-medium">
                  <a href={CONTACT.phoneHref} className="text-cream/75 transition-colors hover:text-lime">
                    {CONTACT.phoneLabel}
                  </a>
                  <a
                    href={CONTACT.mapLink}
                    target="_blank"
                    rel="noreferrer"
                    className="text-cream/75 transition-colors hover:text-lime"
                  >
                    Xorazm viloyati
                  </a>
                  <a href={CONTACT.instagram} target="_blank" rel="noreferrer" className="text-cream/75 transition-colors hover:text-lime">
                    Instagram
                  </a>
                  <a href={CONTACT.telegram} target="_blank" rel="noreferrer" className="text-cream/75 transition-colors hover:text-lime">
                    Telegram
                  </a>
                  <a
                    href={CONTACT.site}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-cream/75 transition-colors hover:text-lime"
                  >
                    <Globe size={15} /> testtoday.uz
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-16 flex flex-col gap-4 border-t border-cream/15 pt-7 text-[12px] text-cream/50 sm:flex-row sm:items-center sm:justify-between sm:text-[13px]">
            <p>© {new Date().getFullYear()} Today Ta’lim Markazi. Barcha huquqlar himoyalangan.</p>
            <a
              href="#home"
              className="inline-flex w-fit items-center gap-2 rounded-full border border-cream/20 px-4 py-2 font-semibold text-cream/70 transition-colors hover:border-lime hover:text-lime"
            >
              Yuqoriga <ArrowUp size={14} />
            </a>
          </div>
        </Reveal>
      </footer>

      {/* ---------- Mobil pastki panel ---------- */}
      {!menuOpen && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t border-line bg-cream/95 px-4 py-3 backdrop-blur md:hidden"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <a
            href={CONTACT.phoneHref}
            className="flex flex-1 items-center justify-center gap-2 rounded-full border border-line py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-forest"
          >
            <Phone size={14} /> Qo‘ng‘iroq
          </a>
          <a
            href="#application"
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-moss py-3 text-[10px] font-bold uppercase tracking-[0.12em] text-cream"
          >
            Yozilish <ArrowUpRight size={14} />
          </a>
        </div>
      )}
    </div>
  );
}

export default HomePage;
