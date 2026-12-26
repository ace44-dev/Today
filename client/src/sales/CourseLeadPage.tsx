import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { getCourses } from "../services/api";
import { getPublicCampaign } from "../services/salesApi";
import PublicLeadForm from "./PublicLeadForm";

const FALLBACK = ["Ingliz tili", "Rus tili", "Matematika", "IELTS"];

/** Reklama havolasi (`/kurs?c=<kod>`) va hamkor havolasi (`/kurs?h=<kod>`) ochadigan sahifa. Faqat forma — telefonda tez to'ldiriladi. */
export default function CourseLeadPage() {
  const [params] = useSearchParams();
  const slug = (params.get("c") ?? "").trim();
  const partner = (params.get("h") ?? "").trim();
  const [courses, setCourses] = useState<string[]>(FALLBACK);
  const [campaign, setCampaign] = useState<{ name: string; course: string | null } | null>(null);

  useEffect(() => {
    getCourses().then((list) => { if (Array.isArray(list) && list.length) setCourses(list.map((item) => item.title)); }).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (slug) getPublicCampaign(slug).then(setCampaign).catch(() => setCampaign(null));
  }, [slug]);

  const list = campaign?.course && !courses.includes(campaign.course) ? [campaign.course, ...courses] : courses;
  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="mx-auto max-w-xl">
        <a href="/" className="inline-flex items-center gap-2 font-display text-lg font-bold text-forest"><GraduationCap size={24} /> Today Ta’lim</a>
        <h1 className="mt-6 font-display text-3xl font-bold leading-tight">Kursga yoziliş va bepul maslahat</h1>
        <p className="mt-3 text-sm leading-6 text-ink/60">Formani töldiring: markaz xodimi siz bilan telefon orqali boğlanib, kurslar, narxlar va dars vaqtlari haqida aytib beradi.</p>
        <div className="mt-8 rounded-[2rem] border border-line bg-cream p-6 shadow-[0_40px_80px_-50px_rgba(0,0,0,0.35)] sm:p-8">
          <PublicLeadForm courses={list} campaign={slug || undefined} partner={partner || undefined} defaultCourse={campaign?.course ?? undefined} />
        </div>
      </div>
    </main>
  );
}
