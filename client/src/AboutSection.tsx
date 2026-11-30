import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Heart,
  PlayCircle,
  Trophy,
} from "lucide-react";
import Reveal from "./components/Reveal";

const facts: [string, string][] = [
  ["Tashkil topgan sana", "2019-yil 16-sentabr"],
  ["Ta’lim yo‘nalishi", "Fanlar va xorijiy tillar"],
  ["Shiorimiz", "Yurakdan o‘qitamiz!"],
  ["Ish tajribasi", "7 yil"],
  ["Ta’lim xizmatidan foydalanganlar", "9 000+ o‘quvchi"],
  ["Test va til sertifikatlari natijasi", "89,6%"],
  ["Ustozlar va servis xodimlari", "60 ga yaqin"],
];

const projects = [
  {
    title: "Qahramon Ota-Ona",
    subtitle: "Loyiha videosi",
    description: "Qahramon Ota-Ona loyihasidan lavhalar.",
    video: "/videos/qahramon-ota-ona.mp4",
    startAt: 0.5,
    icon: PlayCircle,
  },
  {
    title: "TODAY sovrini",
    subtitle: "1–3-mavsum",
    description: "TODAY sovrini loyihasining 1–3-mavsumlari.",
    video: "/videos/today-sovrini.mp4",
    startAt: 8,
    icon: Trophy,
  },
];

const label = "text-[11px] font-extrabold uppercase tracking-[0.24em] text-moss";

export default function AboutSection() {
  return (
    <section id="about" className="scroll-mt-24 bg-paper px-5 py-24 sm:px-8 sm:py-32">
      <div className="mx-auto max-w-[1400px]">
        {/* Sarlavha */}
        <Reveal className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr] lg:items-end">
          <div>
            <p className={label}>Biz haqimizda</p>
            <h2 className="mt-4 font-display break-words text-[clamp(1.75rem,4.4vw,3.5rem)] font-bold leading-[1.08] tracking-tight">
              Bilim bilan <span className="font-serif font-normal italic text-moss">kelajak</span> sari
            </h2>
          </div>
          <p className="max-w-md text-sm leading-7 text-ink/55 lg:justify-self-end">
            Today Ta’lim Markazi — Xorazmda faoliyat yurituvchi, o‘quvchilarning bilim va salohiyatini
            rivojlantirishga intiluvchi ta’lim markazi.
          </p>
        </Reveal>

        {/* Asosiy yo‘nalishlar */}
        <div className="mt-14 grid gap-4 md:grid-cols-2">
          <Reveal className="h-full">
            <article className="group flex h-full flex-col rounded-[1.75rem] border border-line bg-cream p-7 transition-all duration-300 hover:-translate-y-1 hover:border-moss/50 hover:shadow-[0_30px_60px_-40px_rgba(22,163,74,0.5)] sm:p-9">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-mint text-moss transition-colors group-hover:bg-moss group-hover:text-cream">
                <GraduationCap size={23} />
              </div>
              <h3 className="mt-7 font-display text-xl font-semibold">Ta’lim — kelajakka sarmoya</h3>
              <p className="mt-3 max-w-sm text-[13px] leading-7 text-ink/55">
                Biz fanlar va xorijiy tillarni o‘rganish, imtihonlarga tayyorlanish hamda o‘quvchilarning
                maqsadlariga erishishiga ko‘maklashamiz.
              </p>
              <span className="mt-7 inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-moss">
                <BookOpen size={14} /> Fanlar va tillar
              </span>
            </article>
          </Reveal>

          <Reveal delay={80} className="h-full">
            <article className="flex h-full flex-col justify-between rounded-[1.75rem] bg-moss p-7 text-cream shadow-[0_36px_70px_-46px_rgba(22,163,74,0.8)] sm:p-9">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-cream/15 text-lime">
                <Heart size={23} />
              </div>
              <div>
                <h3 className="mt-7 font-display text-xl font-semibold">Bilim va tajriba</h3>
                <p className="mt-3 max-w-sm text-[13px] leading-7 text-cream/75">
                  Tajribali ustozlar, tizimli darslar va qulay o‘quv muhiti orqali o‘quvchilarning
                  rivojlanishini qo‘llab-quvvatlaymiz.
                </p>
                <p className="mt-8 border-t border-cream/20 pt-5 font-serif text-2xl italic text-lime">
                  “Yurakdan o‘qitamiz!”
                </p>
              </div>
            </article>
          </Reveal>
        </div>

        {/* Ma’lumot, video va loyihalar */}
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
          {/* Chap ustun */}
          <div className="grid gap-4">
            <Reveal>
              <div className="rounded-[1.75rem] border border-line bg-cream p-6 sm:p-8">
                <h3 className="flex items-center gap-2.5 font-display text-lg font-semibold">
                  <CheckCircle2 size={18} className="text-moss" />
                  Markaz haqida ma’lumot
                </h3>

                <dl className="mt-6 divide-y divide-line">
                  {facts
                    .filter(([key]) => key !== "Shiorimiz")
                    .map(([key, value]) => (
                      <div key={key} className="flex items-baseline justify-between gap-6 py-3.5">
                        <dt className="text-xs leading-5 text-ink/45">{key}</dt>
                        <dd className="text-right text-[13px] font-semibold leading-5">{value}</dd>
                      </div>
                    ))}
                </dl>
              </div>
            </Reveal>

            <Reveal delay={60}>
              <article className="flex flex-col rounded-[1.75rem] border border-line bg-cream p-5 sm:p-7">
                <h3 className="flex items-center gap-3 font-display text-xl font-semibold">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint text-moss">
                    <Heart size={19} />
                  </span>
                  Birgalikda orzu qilamiz
                </h3>
                <p className="mt-4 text-[13px] leading-7 text-ink/55">
                  Today Ta’lim Markazida o‘quvchilar o‘z maqsadlarini belgilab, kelajak rejalari ustida
                  birgalikda ishlaydilar. Har bir orzu — yangi maqsad sari tashlangan qadam.
                </p>

                <div className="mt-5 overflow-hidden rounded-[1.35rem] bg-ink">
                  <video
                    className="aspect-square w-full object-contain"
                    src="/videos/vision-board-date.mp4"
                    controls
                    playsInline
                    preload="metadata"
                    aria-label="Vision Board 2026 videosi"
                  >
                    Brauzeringiz videoni qo‘llab-quvvatlamaydi.
                  </video>
                </div>

                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-moss">
                    Vision Board — 2026
                  </p>
                  <p className="mt-2 text-[13px] leading-7 text-ink/55">
                    Maqsadlar, orzular va yangi imkoniyatlar. Birgalikda rejalashtiramiz, o‘rganamiz va
                    kelajak sari intilamiz.
                  </p>
                </div>
              </article>
            </Reveal>

            <Reveal delay={90}>
              <div className="rounded-[1.75rem] bg-mint p-6 sm:p-7">
                <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-moss">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-moss opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-moss" />
                  </span>
                  Yangi guruhlarga qabul ochiq
                </p>
                <p className="mt-2 text-[13px] leading-6 text-forest/70">
                  Mos kurs va darajani tanlashda bepul yordam beramiz.
                </p>
                <a
                  href="#application"
                  className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-forest underline underline-offset-4 transition-colors hover:text-moss"
                >
                  Ariza qoldirish <ArrowUpRight size={14} />
                </a>
              </div>
            </Reveal>
          </div>

          {/* O‘ng ustun — loyiha videolari */}
          <div className="grid gap-4">
            {projects.map(({ title, subtitle, description, video, startAt, icon: Icon }, index) => (
              <Reveal key={title} delay={index * 80}>
                <article className="group flex h-full flex-col rounded-[1.75rem] border border-line bg-cream p-3 transition-all duration-300 hover:-translate-y-1 hover:border-moss/50">
                  <div className="flex items-center gap-3 px-2 py-2">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint text-moss transition-colors group-hover:bg-moss group-hover:text-cream">
                      <Icon size={18} />
                    </span>
                    <div className="min-w-0">
                      <h4 className="font-display text-base font-semibold leading-tight">{title}</h4>
                      <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">
                        {subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 overflow-hidden rounded-[1.25rem] bg-ink">
                    <video
                      className="aspect-video w-full object-cover"
                      src={`${video}#t=${startAt}`}
                      controls
                      playsInline
                      preload="metadata"
                      aria-label={`${title} loyihasi videosi`}
                    >
                      Brauzeringiz videoni qo‘llab-quvvatlamaydi.
                    </video>
                  </div>

                  <p className="px-2 pb-1 pt-4 text-xs leading-6 text-ink/55">{description}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}