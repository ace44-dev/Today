import { useEffect, useState } from "react";
import { Check, Copy, Handshake } from "lucide-react";
import { getMyPartner, partnerLink, type PartnerMe } from "../services/salesApi";
import { uzNum } from "../lib/num";

const sum = (value: number) => `${uzNum.format(Math.round(value))} söm`;

/**
 * "Bizlar bilan hamkorlik": xodim va o'quvchi profilidagi karta. Shaxsiy havola, taklif qilinganlar va hamyon.
 * `load` berilmasa xodim hisobi bilan yuklanadi (o'quvchi kabineti o'z so'rovini beradi).
 */
export default function PartnerCard({ load = getMyPartner }: { load?: () => Promise<PartnerMe> }) {
  const [data, setData] = useState<PartnerMe | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    load().then((result) => { if (alive) setData(result); }).catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [load]);

  if (error) return <p className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-500">Hamkorlik kartasi yuklanmadi: {error}</p>;
  if (!data) return null;
  const { partner, reward } = data;
  const link = partnerLink(partner.slug);
  const paid = partner.earned - partner.unpaid;

  async function copy() {
    try { await navigator.clipboard.writeText(link); } catch { window.prompt("Havolani nusxalang", link); return; }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="flex items-center gap-2 text-base font-bold text-gray-900"><Handshake size={18} className="text-green-700" /> Bizlar bilan hamkorlik</h3>
      <p className="mt-1.5 text-sm leading-6 text-gray-600">
        Tanişlaringizni kursga taklif qiling: ular şu havola orqali ariza qoldiradi.
        {reward > 0 ? <> Taklif qilgan odamingiz öquvçi bölib birinçi oyni töliq tölasa, hamyoningizga <b className="text-gray-900">{sum(reward)}</b> yoziladi.</> : " Mukofot summasini markaz tez orada e’lon qiladi."}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-800">{link}</code>
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-xl bg-green-700 px-3 py-2 text-sm font-semibold text-white hover:bg-green-800">
          {copied ? <><Check size={16} /> Nusxalandi</> : <><Copy size={16} /> Havolani nusxalaş</>}
        </button>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact label="Taklif qilinganlar" value={String(partner.leads)} />
        <Fact label="Öquvçi böldi" value={String(partner.enrolled)} />
        <Fact label="Hamyonda (olinmagan)" value={sum(partner.unpaid)} strong />
        <Fact label="Olib bölingan" value={sum(paid)} />
      </dl>
      {partner.unpaid > 0 && <p className="mt-3 text-sm text-gray-600">Pulni moliyaçidan naqd yoki kartaga olasiz.</p>}
    </section>
  );
}

function Fact({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className={`mt-0.5 tabular-nums ${strong ? "text-lg font-bold text-green-800" : "font-semibold text-gray-900"}`}>{value}</dd>
    </div>
  );
}
