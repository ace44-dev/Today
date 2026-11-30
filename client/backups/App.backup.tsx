import { useState, type FormEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  GraduationCap,
  MapPin,
  Menu,
  Phone,
  Send,
  Star,
  Users,
  X,
} from "lucide-react";

const courses = [
  {
    title: "Ingliz tili",
    subtitle: "Noldan boshlab erkin muloqotgacha",
    level: "Barcha darajalar",
    icon: "🇬🇧",
  },
  {
    title: "IELTS",
    subtitle: "Xalqaro imtihonga puxta tayyorgarlik",
    level: "Imtihonga tayyorgarlik",
    icon: "🎯",
  },
  {
    title: "Rus tili",
    subtitle: "Kundalik va professional muloqot",
    level: "Barcha darajalar",
    icon: "🇷🇺",
  },
  {
    title: "Matematika",
    subtitle: "Mantiqiy fikrlash va mustahkam bilim",
    level: "Maktab o‘quvchilari",
    icon: "📐",
  },
  {
    title: "Turk tili",
    subtitle: "Til va madaniyatni birgalikda o‘rganing",
    level: "Barcha darajalar",
    icon: "🇹🇷",
  },
  {
    title: "Koreys tili",
    subtitle: "Yangi til va yangi imkoniyatlar",
    level: "Boshlang‘ich va yuqori",
    icon: "🇰🇷",
  },
];

const advantages = [
  {
    icon: GraduationCap,
    title: "Tajribali ustozlar",
    description:
      "Bilim va tajribaga asoslangan tushunarli darslar.",
  },
  {
    icon: Users,
    title: "Qulay guruhlar",
    description:
      "O‘quvchilar bilan individual ishlashga e’tibor.",
  },
  {
    icon: CheckCircle2,
    title: "Natijaga yo‘naltirilgan",
    description:
      "Bilimlarni muntazam tekshirish va rivojlanishni kuzatish.",
  },
];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [course, setCourse] = useState("Ingliz tili");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    // Hozircha ariza faqat frontendda tasdiqlanadi.
    // Keyingi bosqichda NestJS API bilan bog‘laymiz.
    setSubmitted(true);
  }

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Navigatsiya */}
      <header className="sticky top-0 z-50 border-b border-gray-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3 sm:px-8">
          <a
            href="#home"
            className="flex shrink-0 items-center gap-3"
            onClick={closeMenu}
          >
            <img
              src="../public/logo.png"
              alt="Today Ta'lim Markazi logotipi"
              className="h-12 w-12 rounded-full object-contain sm:h-14 sm:w-14"
            />
            <div>
              <p className="text-lg font-extrabold tracking-tight sm:text-xl">
                Today Ta'lim
              </p>
              <p className="text-xs font-medium text-green-700">
                Ta'lim markazi
              </p>
            </div>
          </a>

          <nav className="hidden items-center gap-7 md:flex">
            <a href="#home" className="text-sm text-gray-600 hover:text-green-700">
              Bosh sahifa
            </a>
            <a href="#courses" className="text-sm text-gray-600 hover:text-green-700">
              Kurslar
            </a>
            <a href="#about" className="text-sm text-gray-600 hover:text-green-700">
              Biz haqimizda
            </a>
            <a href="#contact" className="text-sm text-gray-600 hover:text-green-700">
              Aloqa
            </a>
          </nav>

          <a
            href="#application"
            className="hidden items-center gap-2 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-700 sm:inline-flex"
          >
            Kursga yozilish <ArrowRight size={16} />
          </a>

          <button
            type="button"
            aria-label={menuOpen ? "Menyuni yopish" : "Menyuni ochish"}
            onClick={() => setMenuOpen(!menuOpen)}
            className="rounded-lg p-2 hover:bg-gray-100 md:hidden"
          >
            {menuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {menuOpen && (
          <nav className="border-t border-gray-100 bg-white px-5 py-4 md:hidden">
            {[
              ["Bosh sahifa", "#home"],
              ["Kurslar", "#courses"],
              ["Biz haqimizda", "#about"],
              ["Aloqa", "#contact"],
              ["Kursga yozilish", "#application"],
            ].map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={closeMenu}
                className="block rounded-lg px-3 py-3 text-sm font-medium hover:bg-green-50 hover:text-green-700"
              >
                {label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <main>
        {/* Bosh sahifa */}
        <section
          id="home"
          className="relative overflow-hidden bg-linear-to-br from-green-50 via-white to-white"
        >
          <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-green-100/70 blur-3xl" />

          <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-28 lg:grid-cols-2 lg:gap-16">
            <div>
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-green-200 bg-white px-4 py-2 text-sm font-medium text-green-800 shadow-sm">
                <Star size={15} className="fill-green-500 text-green-500" />
                Kelajagingiz uchun bugun harakat qiling
              </div>

              <h1 className="max-w-2xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Bilim sari qadamni{" "}
                <span className="text-green-600">bugun</span> boshlang.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-8 text-gray-600 sm:text-lg">
                Today Ta'lim Markazi bilan yangi tillarni o‘rganing,
                bilimlaringizni rivojlantiring va oldingizga qo‘ygan
                maqsadlaringiz sari intiling.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <a
                  href="#courses"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-6 py-4 font-semibold text-white transition hover:bg-green-700"
                >
                  Kurslarni ko‘rish <ArrowRight size={18} />
                </a>
                <a
                  href="#application"
                  className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white px-6 py-4 font-semibold transition hover:border-green-300 hover:bg-green-50"
                >
                  Bepul maslahat olish
                </a>
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-gray-600">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 size={17} className="text-green-600" />
                  Qulay o‘quv muhiti
                </span>
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 size={17} className="text-green-600" />
                  Turli yo‘nalishlar
                </span>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-lg">
              <div className="absolute inset-5 rounded-\[2rem\] bg-green-200/50 blur-2xl" />
              <div className="relative rounded-\[2rem\] border border-green-100 bg-white p-6 shadow-xl shadow-green-900/5 sm:p-9">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500">
                      Sizning kelajagingiz
                    </p>
                    <h2 className="mt-1 text-2xl font-bold">
                      Yangi imkoniyatlar
                    </h2>
                  </div>
                  <div className="rounded-2xl bg-green-100 p-3 text-green-700">
                    <BookOpen size={28} />
                  </div>
                </div>

                <div className="my-7 flex justify-center rounded-3xl bg-linear-to-br from-green-50 to-white p-5">
                  <img
                    src=""
                    alt="Today Ta'lim"
                    className="h-48 w-48 object-contain sm:h-56 sm:w-56"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-gray-50 p-4">
                    <p className="text-sm text-gray-500">O‘rganish</p>
                    <p className="mt-1 font-bold">Har kuni</p>
                  </div>
                  <div className="rounded-2xl bg-green-50 p-4">
                    <p className="text-sm text-green-700">Maqsad</p>
                    <p className="mt-1 font-bold text-green-800">
                      Yuksalish
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Kurslar */}
        <section id="courses" className="scroll-mt-24 px-5 py-20 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="mx-auto max-w-2xl text-center">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-green-700">
                Bizning kurslarimiz
              </p>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Maqsadingizga mos yo‘nalishni tanlang
              </h2>
              <p className="mt-4 leading-7 text-gray-600">
                O‘zingizga kerakli kursni toping va o‘rganishni bugunoq boshlang.
              </p>
            </div>

            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {courses.map((item) => (
                <article
                  key={item.title}
                  className="group rounded-2xl border border-gray-200 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-green-300 hover:shadow-xl hover:shadow-green-900/5"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-3xl">
                      {item.icon}
                    </div>
                    <ArrowRight
                      size={20}
                      className="text-gray-300 transition group-hover:translate-x-1 group-hover:text-green-600"
                    />
                  </div>
                  <h3 className="mt-6 text-xl font-bold">{item.title}</h3>
                  <p className="mt-2 min-h-12 text-sm leading-6 text-gray-600">
                    {item.subtitle}
                  </p>
                  <p className="mt-4 inline-flex rounded-full bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600">
                    {item.level}
                  </p>
                  <a
                    href="#application"
                    onClick={() => setCourse(item.title)}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-green-200 px-4 py-3 text-sm font-semibold text-green-700 transition hover:bg-green-600 hover:text-white"
                  >
                    Kursga yozilish <ArrowRight size={16} />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Afzalliklar */}
        <section id="about" className="scroll-mt-24 bg-gray-50 px-5 py-20 sm:px-8 sm:py-24">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-2xl">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-green-700">
                Nima uchun biz?
              </p>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Ta'lim — kelajakka kiritilgan sarmoya
              </h2>
              <p className="mt-4 leading-7 text-gray-600">
                Biz o‘quvchilarga bilim olish jarayonini tushunarli,
                maqsadli va qulay qilishga intilamiz.
              </p>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {advantages.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-gray-200 bg-white p-7"
                >
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-100 text-green-700">
                    <Icon size={24} />
                  </div>
                  <h3 className="mt-5 text-lg font-bold">{title}</h3>
                  <p className="mt-3 text-sm leading-7 text-gray-600">
                    {description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Ariza formasi */}
        <section
          id="application"
          className="scroll-mt-24 px-5 py-20 sm:px-8 sm:py-24"
        >
          <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:gap-20">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-green-700">
                Birinchi qadam
              </p>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Kursga yozilish uchun ariza qoldiring
              </h2>
              <p className="mt-5 max-w-lg leading-8 text-gray-600">
                Ma'lumotlaringizni kiriting va sizni qiziqtirgan yo‘nalishni
                tanlang. Markaz xodimi bilan bog‘lanish tartibini keyingi
                bosqichda backend orqali yo‘lga qo‘yamiz.
              </p>

              <div id="contact" className="mt-8 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-green-50 p-3 text-green-700">
                    <MapPin size={21} />
                  </div>
                  <div>
                    <p className="font-semibold">Manzil</p>
                    <p className="text-sm text-gray-600">
                      Xorazm viloyati
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-green-50 p-3 text-green-700">
                    <Clock3 size={21} />
                  </div>
                  <div>
                    <p className="font-semibold">Dars jadvali</p>
                    <p className="text-sm text-gray-600">
                      Jadval haqida markazdan ma'lumot oling
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="rounded-xl bg-green-50 p-3 text-green-700">
                    <Phone size={21} />
                  </div>
                  <div>
                    <p className="font-semibold">Bog‘lanish</p>
                    <p className="text-sm text-gray-600">
                      Telefon raqamini markaz ma'lumotlari bilan to‘ldiring
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xl shadow-gray-900/5 sm:p-8">
              {submitted ? (
                <div className="py-10 text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-green-700">
                    <CheckCircle2 size={34} />
                  </div>
                  <h3 className="mt-5 text-2xl font-bold">
                    Ariza tayyor!
                  </h3>
                  <p className="mt-3 leading-7 text-gray-600">
                    Bu demo versiya. Ariza serverga yuborilmadi.
                    Backend integratsiyasini qo‘shganimizdan keyin
                    ma'lumotlar bazasiga saqlanadi.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmitted(false)}
                    className="mt-6 rounded-xl bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700"
                  >
                    Yangi ariza
                  </button>
                </div>
              ) : (
                <>
                  <h3 className="text-2xl font-bold">Ariza qoldirish</h3>
                  <p className="mt-2 text-sm text-gray-500">
                    Barcha maydonlarni to‘ldiring.
                  </p>

                  <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                    <div>
                      <label
                        htmlFor="fullName"
                        className="mb-2 block text-sm font-semibold"
                      >
                        Ism va familiya
                      </label>
                      <input
                        id="fullName"
                        name="fullName"
                        type="text"
                        autoComplete="name"
                        required
                        minLength={3}
                        value={fullName}
                        onChange={(event) => setFullName(event.target.value)}
                        placeholder="Ism va familiyangiz"
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-500 focus:ring-4 focus:ring-green-50"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="phone"
                        className="mb-2 block text-sm font-semibold"
                      >
                        Telefon raqami
                      </label>
                      <input
                        id="phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        required
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="+998 90 123 45 67"
                        className="w-full rounded-xl border border-gray-200 px-4 py-3 outline-none transition placeholder:text-gray-400 focus:border-green-500 focus:ring-4 focus:ring-green-50"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="course"
                        className="mb-2 block text-sm font-semibold"
                      >
                        Kursni tanlang
                      </label>
                      <select
                        id="course"
                        name="course"
                        value={course}
                        onChange={(event) => setCourse(event.target.value)}
                        className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-50"
                      >
                        {courses.map((item) => (
                          <option key={item.title} value={item.title}>
                            {item.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    <button
                      type="submit"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-green-600 px-5 py-4 font-semibold text-white transition hover:bg-green-700"
                    >
                      Ariza yuborish <Send size={17} />
                    </button>

                    <p className="text-center text-xs leading-5 text-gray-500">
                      Tugmani bosish hozircha faqat demo tasdiqlashni ko‘rsatadi.
                    </p>
                  </form>
                </>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-100 bg-white px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 sm:flex-row">
          <a href="#home" className="flex items-center gap-3">
            <img
              src="../public/logo.png"
              alt=""
              className="h-10 w-10 rounded-full object-contain"
            />
            <div>
              <p className="font-bold">Today Ta'lim Markazi</p>
              <p className="text-xs text-gray-500">
                Bilim bilan kelajak sari
              </p>
            </div>
          </a>

          <p className="text-center text-sm text-gray-500">
            © {new Date().getFullYear()} Today Ta'lim Markazi. Barcha huquqlar himoyalangan.
          </p>

          <a
            href="#home"
            className="inline-flex items-center gap-2 text-sm font-semibold text-green-700 hover:text-green-800"
          >
            Yuqoriga <ArrowRight size={16} className="-rotate-90" />
          </a>
        </div>
      </footer>
    </div>
  );
}

export default App;
