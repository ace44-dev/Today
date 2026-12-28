import { useEffect, useState } from "react";
import { GraduationCap, Send } from "lucide-react";
import { getPartnerBot } from "../services/salesApi";

/** "Bizlar bilan hamkorlik": hamkor Telegram botda ro'yxatdan o'tadi va o'quvchilarni o'sha yerda qo'shadi. */
export default function PartnerPage() {
  const [botUrl, setBotUrl] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    getPartnerBot().then((r) => setBotUrl(r.url)).catch(() => setBotUrl(null));
  }, []);

  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="mx-auto max-w-xl">
        <a href="/" className="inline-flex items-center gap-2 font-display text-lg font-bold text-forest"><GraduationCap size={24} /> Today Ta’lim</a>
        <h1 className="mt-6 font-display text-3xl font-bold leading-tight">Bizlar bilan hamkorlik</h1>
        <p className="mt-3 text-[15px] leading-7 text-ink/70">
          Tanişlaringiz, qöşnilaringiz yoki mijozlaringiz orasida farzandini öqitmoqçi bölganlar bormi? Ularni Today Ta’limga taklif qiling.
          Siz taklif qilgan odam kursga yozilib birinçi oyni tölasa, markaz sizga mukofot töleydi.
        </p>
        <ol className="mt-5 space-y-2 text-sm leading-6 text-ink/70">
          <li><b className="text-ink">Telegram botda röyxatdan öting.</b> Botni oçib, telefon raqamingizni ulaşing.</li>
          <li><b className="text-ink">Öquvçilarni qöşing.</b> Botda anketani töldiring yoki şaxsiy havolangizni tanişlaringizga yuboring.</li>
          <li><b className="text-ink">Mukofotni oling.</b> Hamyoningiz botda körinadi, pulni naqd yoki kartaga olasiz.</li>
        </ol>

        <div className="mt-8 rounded-[2rem] border border-line bg-cream p-6 shadow-[0_40px_80px_-50px_rgba(0,0,0,0.35)] sm:p-8">
          {botUrl ? (
            <>
              <a href={botUrl} target="_blank" rel="noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-forest py-4 text-[15px] font-bold text-cream transition hover:bg-forest/90">
                <Send size={18} /> Telegram'da röyxatdan ötiş
              </a>
              <p className="mt-3 text-center text-sm text-ink/60">
                Tugma işlamasa, Telegram'da qidiring: <a href={botUrl} target="_blank" rel="noreferrer" className="font-semibold text-forest">@{botUrl.replace("https://t.me/", "")}</a>
              </p>
            </>
          ) : botUrl === null ? (
            <p className="text-center text-sm leading-6 text-ink/70">Hamkorlar boti hozir ulanmagan. Biz bilan telefon orqali bog‘laning.</p>
          ) : (
            <div className="h-14 animate-pulse rounded-full bg-white" aria-label="Yuklanmoqda" />
          )}
        </div>
      </div>
    </main>
  );
}
