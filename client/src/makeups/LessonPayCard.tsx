import { useEffect, useState } from "react";
import { Banknote } from "lucide-react";
import { getLessonPay, type LessonPay } from "./makeupsApi";

const sum = (value: number) => `${new Intl.NumberFormat("uz-UZ").format(value)} so‘m`;
const currentPeriod = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`; };

/** Xodimning shu oydagi dars to'lovi: o'qituvchi — o'tgan (o'quvchi qatnashgan) darslar; support teacher — o'tib bergan qoldirilgan darslar. */
export default function LessonPayCard() {
  const [data, setData] = useState<LessonPay | null>(null);
  const [period, setPeriod] = useState(currentPeriod());

  useEffect(() => {
    getLessonPay(period).then(setData).catch(() => setData(null));
  }, [period]);

  if (!data) return null;
  const teacher = data.teachers[0];
  const support = data.supports[0];
  return (
    <section aria-label="Dars to‘lovi" className="my-4 rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold"><Banknote size={18} /> Dars to‘lovi</h3>
        <input type="month" value={period} max={currentPeriod()} onChange={(event) => event.target.value && setPeriod(event.target.value)} className="h-9 rounded-lg border border-gray-200 px-2 text-sm" aria-label="Davr" />
      </div>
      <p className="mt-1 text-sm text-gray-500">Stavka: o‘qituvchi — {sum(data.settings.teacherRate)}, support teacher — {sum(data.settings.supportRate)} (bitta o‘quvchining bitta darsi uchun).</p>
      {teacher && (
        <p className="mt-3 text-sm">O‘tgan darslar: <b>{teacher.paid}</b> ta → <b className="text-green-700">{sum(teacher.amount)}</b>
          {teacher.unpaid > 0 && <span className="text-gray-500"> · o‘quvchi kelmagan {teacher.unpaid} ta dars hisoblanmaydi (support teacher o‘tadi)</span>}</p>
      )}
      {support && <p className="mt-3 text-sm">O‘tib bergan qoldirilgan darslar: <b>{support.done}</b> ta → <b className="text-green-700">{sum(support.amount)}</b></p>}
      {!teacher && !support && <p className="mt-3 text-sm text-gray-500">Bu oyda hisoblangan dars yo‘q.</p>}
    </section>
  );
}
