import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link2, Phone, PhoneCall, Plus, Search, Settings, Users } from "lucide-react";
import { getAdminUser } from "../services/auth";
import {
  addLeadCall, assignLead, createManualLead, getLead, getLeads, getLinkCandidates, getSalesStaff, linkLead,
  CALL_RESULTS, PARTNER_KIND_LABEL, RESULT_LABEL, SOURCE_LABEL, STATUS_LABEL, STATUS_SHORT, STATUS_TONE,
  type CallResult, type ChildInput, type Lead, type LeadDetail, type LeadList, type LeadStatus,
} from "../services/salesApi";
import PhoneInput from "../components/PhoneInput";
import { Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "../admin/ui";
import DayInput from "../components/DayInput";
import BirthDateInput from "../components/BirthDateInput";
import { getMyFilials } from "../services/filialApi";
import { NewPartners, SalesSettingsDialog } from "./PartnerTabs";

type Tab = "pool" | "mine" | "all" | "partnerLeads" | "partners";
const tabsFor = (isSuper: boolean): [Tab, string][] => [
  ["pool", "Umumiy baza"], isSuper ? ["all", "Hamma lidlar"] : ["mine", "Mening lidlarim"],
  ["partnerLeads", "Hamkorlardan tuşgan lidlar"], ["partners", "Hamkorlar"],
];

/** Qayta qo'ng'iroq: sana kun.oy.yil ko'rinishida (yoki "Bugun"), soat qo'lda HH:MM. Tugmalar ko'paytirilmaydi. */
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Sana Toshkent vaqti bo'yicha (brauzer boshqa vaqt mintaqasida bo'lsa ham "Bugun" to'g'ri kun).
const ymd = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date(Date.now() + offset * 86_400_000));

function QuickWhen({ day, time, onDay, onTime }: { day: string; time: string; onDay: (v: string) => void; onTime: (v: string) => void }) {
  const today = ymd(0);
  return (
    <div className="mt-1 flex flex-wrap items-end gap-2">
      <button type="button" onClick={() => onDay(today)} className={`h-10 rounded-xl border px-3 text-sm font-semibold ${day === today ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:border-green-400"}`}>Bugun</button>
      <label className="text-xs font-semibold text-gray-500">Sana (kun.oy.yil)
        <DayInput min={today} value={day} onChange={onDay} className="mt-1 block h-10 w-36 rounded-xl border border-gray-200 px-3 text-sm text-gray-900" aria-label="Sana (kun.oy.yil)" />
      </label>
      <label className="text-xs font-semibold text-gray-500">Soat
        <input value={time} onChange={(e) => onTime(e.target.value.replace(/[^\d:]/g, "").slice(0, 5))} inputMode="numeric" placeholder="11:00" pattern="([01]\d|2[0-3]):[0-5]\d" title="Soat:daqiqa, masalan 11:00" className="mt-1 block h-10 w-24 rounded-xl border border-gray-200 px-3 text-sm text-gray-900" aria-label="Soat (11:00)" />
      </label>
    </div>
  );
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
const birth = (value: string | null) => (value ? value.split("-").reverse().join(".") : "—");
const daysLeft = (iso: string | null) => (iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)) : 0);
const STATUSES = Object.keys(STATUS_SHORT) as LeadStatus[];

function isDue(lead: Lead) {
  if (!lead.callbackAt || lead.status === "enrolled" || lead.status === "rejected") return false;
  const end = new Date(); end.setHours(23, 59, 59, 999);
  return new Date(lead.callbackAt) <= end;
}

/** Sotuv: saytdan va reklama havolalaridan kelgan arizalar. Sotuvchi qöng'iroq qiladi, natijani yozadi va markazga kelishga ko'ndiradi. */
export default function LeadsPage() {
  const isSuper = getAdminUser()?.role === "superadmin";
  const [data, setData] = useState<LeadList | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [due, setDue] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<Tab>("pool");
  const [settings, setSettings] = useState(false);

  const load = useCallback(() => {
    if (tab === "partners") return;
    getLeads({ status: status || undefined, pool: tab === "pool", mine: tab === "mine", due, q: query.trim() || undefined, partner: tab === "partnerLeads" ? true : undefined })
      .then((next) => { setData(next); setError(""); })
      .catch((err: Error) => setError(err.message));
  }, [status, due, query, tab]);

  useEffect(() => {
    const timer = window.setTimeout(load, query ? 300 : 0);
    return () => window.clearTimeout(timer);
  }, [load, query]);

  const stats = data?.stats;
  return (
    <div className="space-y-5">
      <PageHeader icon={<PhoneCall className="h-5 w-5" />} title="Leadlar"
        description="Hamma sotuvçilar uçun bitta umumiy baza. Kim birinçi qöng‘iroq qilib uçrashuv belgilasa, lid şuniki böladi. 10 kun içida markazga kelib röyxatdan ötmasa, lid yana umumiy bazaga qaytadi. Öquvçi birinçi tölovni qilganda KPI sizga yoziladi."
        actions={<div className="flex flex-wrap gap-2">
          {isSuper && <button type="button" className={secondaryButton} onClick={() => setSettings(true)}><Settings size={16} /> Sozlamalar</button>}
          <button type="button" className={primaryButton} onClick={() => setAdding(true)}><Plus size={16} /> Qölda qöşiş</button>
        </div>} />

      {stats && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Umumiy bazada (hali hech kimniki emas)" value={stats.pool} tone={stats.pool ? "text-sky-700" : undefined} hint={isSuper ? undefined : `Sizda: ${stats.mine} ta`} />
          <Stat label="Bugun qöng‘iroq qiliş kerak" value={stats.due} tone={stats.due ? "text-amber-700" : undefined} />
          <Stat label="Şu oy kelgan leadlar / öquvçi böldi" value={`${stats.monthLeads} / ${stats.monthEnrolled}`} />
          <Stat label={isSuper ? "Şu oy öquvçi böldi (hammasi)" : "Sizning KPI (şu oy)"} value={isSuper ? stats.monthEnrolled : money(stats.myMonthKpi)}
            hint={data?.kpiRule?.active ? `Har öquvçi uçun ${money(data.kpiRule.amount)}` : "KPI qoidasi hali yoqilmagan"} />
        </div>
      )}
      {data?.funnel && (
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="text-sm font-semibold text-gray-800">Şu oy voronkasi</div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Ariza tuşdi" value={data.funnel.leads} />
            <Stat label="Markazda röyxatdan ötdi" value={data.funnel.came} tone="text-teal-700" />
            <Stat label="Birinçi oyni töladi" value={data.funnel.paid} tone="text-emerald-700" />
            <Stat label="Tölamay ketdi" value={data.funnel.leftEarly} tone={data.funnel.leftEarly ? "text-rose-700" : undefined} />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1 rounded-2xl bg-gray-100 p-1" role="tablist" aria-label="Lidlar turi">
        {tabsFor(isSuper).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-semibold ${tab === key ? "bg-white text-gray-900 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}>{label}</button>
        ))}
      </div>

      {tab === "partners" ? <NewPartners isSuper={isSuper} /> : <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputClass} pl-9`} placeholder="Ism, telefon yoki kurs böyiça qidiriş" />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} w-auto`} aria-label="Holat">
          <option value="">Hamma holatlar</option>
          {STATUSES.map((key) => <option key={key} value={key}>{STATUS_SHORT[key]}</option>)}
        </select>
        <button type="button" onClick={() => setDue((v) => !v)} className={due ? primaryButton : secondaryButton}>Bugun qöng‘iroq</button>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {data && data.items.length === 0 && <EmptyState icon={<Users className="h-6 w-6" />} title="Lead yöq"
        text={tab === "mine" ? "Uçrashuv belgilagan lidlaringiz şu yerda turadi." : "Saytdan yoki reklama havolasidan ariza kelganda şu yerda çiqadi."} />}
      {data && data.items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[980px] text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Tuğilgan sana</th><th className="px-4 py-3">Telefon</th>
                <th className="px-4 py-3">Kurs</th><th className="px-4 py-3">Qayerdan</th><th className="px-4 py-3">Holat</th><th className="px-4 py-3">Sotuvçi</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((lead) => (
                <tr key={lead.id} onClick={() => setOpenId(lead.id)} className="cursor-pointer border-t border-gray-100 align-top hover:bg-green-50/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{lead.firstName} {lead.lastName}</div>
                    {lead.familyId && <span className="mt-1 inline-block rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">Bir oila (bitta arizada)</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {birth(lead.birthDate)}
                    {lead.sameBirthLeadId && (
                      <div className={`mt-1 rounded-lg px-2 py-1 text-[11px] font-semibold ${lead.sameBirthTwin ? "bg-violet-50 text-violet-700" : "bg-amber-50 text-amber-800"}`}>
                        {lead.sameBirthTwin ? "Egizak: " : "Ikkinçi bola, şu sanada tuğilgan: "}#{lead.sameBirthLeadId} {lead.sameBirthLeadName}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap"><a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 font-semibold text-green-700 hover:underline"><Phone size={14} />{lead.phone}</a></td>
                  <td className="px-4 py-3">{lead.course ?? "—"}</td>
                  <td className="px-4 py-3 text-xs text-gray-600">{lead.partnerName ? <>Hamkor: <b>{lead.partnerName}</b>{lead.partnerKind && <span className="text-gray-400"> ({PARTNER_KIND_LABEL[lead.partnerKind]})</span>}</> : lead.campaignName ? <>Reklama: <b>{lead.campaignName}</b></> : SOURCE_LABEL[lead.source]}<div className="text-gray-400">{when(lead.createdAt)}</div></td>
                  <td className="px-4 py-3">
                    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_TONE[lead.status]}`}>{STATUS_SHORT[lead.status]}</span>
                    {lead.callbackAt && lead.status !== "enrolled" && lead.status !== "rejected" && (
                      <div className={`mt-1 text-xs ${isDue(lead) ? "font-semibold text-amber-700" : "text-gray-500"}`}>{lead.status === "visit_planned" ? "Uçrashuv: " : "Qöng‘iroq: "}{when(lead.callbackAt)}{lead.status === "visit_planned" && lead.visitFilialName ? `, ${lead.visitFilialName}` : ""}</div>
                    )}
                    {lead.studentName && <div className="mt-1 text-xs text-emerald-700">{lead.studentName}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {lead.assigneeName ?? <span className="font-semibold text-sky-700">Umumiy bazada</span>}
                    {lead.releaseAt && !lead.studentId && <div className="text-amber-700">Bazaga qaytişiga {daysLeft(lead.releaseAt)} kun</div>}
                    <div className="text-gray-400">{lead.calls} ta qöng‘iroq{lead.lastCallByName ? `, oxirgisi: ${lead.lastCallByName}` : ""}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </>}

      {settings && <SalesSettingsDialog onClose={() => { setSettings(false); load(); }} />}
      {openId && <LeadDialog id={openId} canLink={Boolean(data?.canLink)} isSuper={isSuper} onClose={() => setOpenId(null)} onChanged={load} />}
      {adding && <ManualLeadDialog onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </div>
  );
}

function Stat({ label, value, tone, hint }: { label: string; value: string | number; tone?: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone ?? "text-gray-900"}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-400">{hint}</div>}
    </div>
  );
}

function LeadDialog({ id, canLink, isSuper, onClose, onChanged }: { id: number; canLink: boolean; isSuper: boolean; onClose: () => void; onChanged: () => void }) {
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CallResult>("no_answer");
  const [filialId, setFilialId] = useState("");
  const [filials, setFilials] = useState<{ id: number; name: string }[]>([]);
  useEffect(() => { getMyFilials().then(setFilials).catch(() => setFilials([])); }, []);
  const [day, setDay] = useState(() => ymd(1));
  const [time, setTime] = useState("10:00");
  const [withTime, setWithTime] = useState(false);
  const [saving, setSaving] = useState(false);
  const [staff, setStaff] = useState<{ id: number; fullName: string }[]>([]);
  const [candidates, setCandidates] = useState<{ id: string; fullName: string; phone: string | null; filialName: string | null }[] | null>(null);

  const reload = useCallback(() => { getLead(id).then(setDetail).catch((err: Error) => setError(err.message)); }, [id]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { if (isSuper) getSalesStaff().then(setStaff).catch(() => setStaff([])); }, [isSuper]);

  const needsTime = result === "callback" || result === "visit_planned";
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try {
      if ((needsTime || withTime) && (!day || !TIME.test(time))) throw new Error("Sana (kun.oy.yil) va soatni (masalan 11:00) töğri yozing.");
      // Vaqt Toshkent bo'yicha (+05:00), brauzer mintaqasidan qat'i nazar.
      const callbackAt = needsTime || withTime ? new Date(`${day}T${time}:00+05:00`).toISOString() : undefined;
      if (result === "visit_planned" && !filialId) throw new Error("Qaysi filialga kelişini tanlang: xabar şu filial menejerlariga boradi.");
      await addLeadCall(id, { result, callbackAt, filialId: result === "visit_planned" ? Number(filialId) : undefined });
      setWithTime(false); setDay(ymd(1)); setTime("10:00"); reload(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); } finally { setSaving(false); }
  }

  const lead = detail?.lead;
  const closed = lead?.status === "enrolled";
  return (
    <Dialog wide title={lead ? `${lead.firstName} ${lead.lastName}` : "Lead"} description={lead ? `Lead #${lead.id} · ${STATUS_LABEL[lead.status]}` : undefined} onClose={onClose}>
      {!detail && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {lead && detail && (
        <div className="space-y-4 text-sm">
          <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
            <Info label="Telefon"><a className="font-semibold text-green-700" href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`}>{lead.phone}</a></Info>
            {lead.extraPhone && <Info label="Qöşimça telefon"><a className="font-semibold text-green-700" href={`tel:${lead.extraPhone.replace(/[^\d+]/g, "")}`}>{lead.extraPhone}</a></Info>}
            <Info label="Tuğilgan sana">{birth(lead.birthDate)}</Info>
            <Info label="Kurs">{lead.course ?? "—"}</Info>
            <Info label="Qayerdan">{lead.partnerName ? <>Hamkor: <b>{lead.partnerName}</b>{lead.partnerKind ? ` (${PARTNER_KIND_LABEL[lead.partnerKind]})` : ""}{lead.partnerPhone && <> · <a className="font-semibold text-green-700" href={`tel:${lead.partnerPhone.replace(/[^\d+]/g, "")}`}>{lead.partnerPhone}</a></>}</> : lead.campaignName ? `Reklama: ${lead.campaignName}` : SOURCE_LABEL[lead.source]}</Info>
            <Info label="Sotuvçi">{lead.assigneeName ?? "Umumiy bazada: kim birinçi uçrashuv belgilasa, şuniki böladi"}</Info>
            {lead.visitFilialName && <Info label="Qaysi filialga keladi">{lead.visitFilialName}</Info>}
            {lead.lastCallAt && <Info label="Oxirgi qöng‘iroq">{when(lead.lastCallAt)}, {lead.lastCallByName ?? ""}</Info>}
          </dl>
          {detail.family.length > 0 && <p className="rounded-xl bg-violet-50 px-3 py-2 text-violet-800">Şu arizada yana: {detail.family.map((f) => `#${f.id} ${f.name} (${birth(f.birthDate)})`).join(", ")}</p>}
          {detail.sameBirth.length > 0 && (
            <div className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">
              <b>Şu kunda tuğilgan boşqa leadlar:</b>
              <ul className="mt-1 list-disc pl-5">{detail.sameBirth.map((s) => <li key={s.id}>#{s.id} {s.name}, {s.phone} — {s.twin ? "egizak (bir oila)" : STATUS_SHORT[s.status]}</li>)}</ul>
              <p className="mt-1 text-xs">Öquvçi röyxatdan ötganda tizim ism va telefon böyiça töğri leadni tanlaydi.</p>
            </div>
          )}
          {lead.releaseAt && !lead.studentId && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">Uçrashuv belgilangan. {when(lead.releaseAt)} gaça ({daysLeft(lead.releaseAt)} kun) markazda röyxatdan ötmasa, lid umumiy bazaga qaytadi.</p>
          )}
          {lead.studentName && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-emerald-800">Markazda röyxatdan ötdi: <b>{lead.studentName}</b>, {when(lead.matchedAt)}</p>}

          {isSuper && !closed && (
            <label className="block font-semibold text-gray-700">Sotuvçini almaştiriş
              <select className={`${inputClass} mt-1`} value={lead.assigneeId ?? ""} onChange={(e) => { assignLead(id, e.target.value ? Number(e.target.value) : null).then(() => { reload(); onChanged(); }).catch((err: Error) => setError(err.message)); }}>
                <option value="">Hech kim</option>
                {staff.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
              </select>
            </label>
          )}

          {!closed && (
            <form onSubmit={submit} className="space-y-3 rounded-2xl border border-gray-200 p-3">
              <div className="font-semibold text-gray-900">Qöng‘iroq natijasi</div>
              <div className="grid gap-2 sm:grid-cols-2">
                {CALL_RESULTS.map((key) => (
                  <label key={key} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 ${result === key ? "border-green-500 bg-green-50" : "border-gray-200"}`}>
                    <input type="radio" name="result" checked={result === key} onChange={() => setResult(key)} />{RESULT_LABEL[key]}
                  </label>
                ))}
              </div>
              {(needsTime || result === "interested" || result === "no_answer") && (
                <div className="font-semibold text-gray-700">
                  {needsTime ? (result === "visit_planned" ? "Uçrashuv vaqti (markazga qaçon keladi)" : "Qaçon qayta qöng‘iroq qiliş") : (
                    <label className="inline-flex cursor-pointer items-center gap-2"><input type="checkbox" checked={withTime} onChange={(e) => setWithTime(e.target.checked)} />Qayta qöng‘iroq vaqtini belgilaş</label>
                  )}
                  {(needsTime || withTime) && <QuickWhen day={day} time={time} onDay={setDay} onTime={setTime} />}
                </div>
              )}
              {result === "visit_planned" && (
                <label className="block text-xs font-semibold text-gray-500">Qaysi filialga keladi <span className="text-red-500">*</span>
                  <select required value={filialId} onChange={(e) => setFilialId(e.target.value)} className={`${inputClass} mt-1`}>
                    <option value="">Filialni tanlang</option>
                    {filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </label>
              )}
              <button type="submit" disabled={saving} className={primaryButton}>Saqlaş</button>
            </form>
          )}

          {canLink && !lead.studentId && lead.birthDate && (
            <div className="rounded-2xl border border-gray-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-gray-900">Öquvçiga qölda boğlaş</span>
                <button type="button" className={secondaryButton} onClick={() => getLinkCandidates(id).then(setCandidates).catch((err: Error) => setError(err.message))}><Link2 size={15} /> Şu sanada tuğilganlarni körsatiş</button>
              </div>
              {candidates && (candidates.length === 0 ? <p className="mt-2 text-gray-500">Şu sanada tuğilgan, boğlanmagan öquvçi yöq.</p> : (
                <ul className="mt-2 space-y-1">
                  {candidates.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 px-3 py-2">
                      <span>{c.fullName} · {c.phone ?? "—"} · {c.filialName ?? ""}</span>
                      <button type="button" className={secondaryButton} onClick={() => linkLead(id, c.id).then(() => { setCandidates(null); reload(); onChanged(); }).catch((err: Error) => setError(err.message))}>Boğlaş</button>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          )}

          <div>
            <div className="mb-2 font-semibold text-gray-900">Qöng‘iroqlar tarixi</div>
            {detail.calls.length === 0 ? <p className="text-gray-500">Hali qöng‘iroq qilinmagan.</p> : (
              <ul className="space-y-2">
                {detail.calls.map((call) => (
                  <li key={call.id} className="rounded-xl bg-gray-50 px-3 py-2">
                    <div className="flex flex-wrap justify-between gap-2"><b>{RESULT_LABEL[call.result]}</b><span className="text-xs text-gray-500">{when(call.at)} · {call.userName ?? ""}</span></div>
                    {call.callbackAt && <div className="text-xs text-gray-600">{call.result === "visit_planned" ? "Uçrashuv" : "Qayta qöng‘iroq"}: {when(call.callbackAt)}</div>}
                    {call.note && <div className="mt-1 text-gray-700">{call.note}</div>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-xs text-gray-500">{label}</dt><dd className="text-gray-900">{children}</dd></div>;
}

const emptyChild = (): ChildInput => ({ firstName: "", lastName: "", birthDate: "", course: "" });

/** Telefon orqali kelgan arizani sotuvchi o'zi kiritadi: ism, tug'ilgan kun, kurs va telefon. */
function ManualLeadDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [children, setChildren] = useState<ChildInput[]>([emptyChild()]);
  const [phone, setPhone] = useState("");
  const [extraPhone, setExtraPhone] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const update = (i: number, patch: Partial<ChildInput>) => setChildren((list) => list.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (children.some((c) => !c.birthDate)) { setError("Tuğilgan kunni töliq va töğri yozing: kun, oy, yil."); return; }
    setSaving(true); setError("");
    try { await createManualLead({ phone, extraPhone: extraPhone || undefined, children }); onSaved(); }
    catch (err) { setError(err instanceof Error ? err.message : "Saqlanmadi."); } finally { setSaving(false); }
  }

  return (
    <Dialog wide title="Leadni qölda qöşiş" description="Telefon qilib yoki markazga kelib sörağan odam. Lead sizga biriktiriladi." onClose={onClose} onSubmit={submit}>
      {children.map((child, i) => (
        <div key={i} className="space-y-2 rounded-2xl border border-gray-200 p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500">
            <span>{children.length > 1 ? `${i + 1}-farzand` : "Öquvçi"}</span>
            {children.length > 1 && <button type="button" className="text-red-600 hover:underline" onClick={() => setChildren((l) => l.filter((_, j) => j !== i))}>Olib taşlaş</button>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-semibold text-gray-500">Ismi <span className="text-red-500">*</span>
              <input required minLength={2} value={child.firstName} onChange={(e) => update(i, { firstName: e.target.value })} className={`${inputClass} mt-1`} placeholder="Masalan, Hasan" />
            </label>
            <label className="text-xs font-semibold text-gray-500">Kurs (ixtiyoriy)
              <input value={child.course} onChange={(e) => update(i, { course: e.target.value })} className={`${inputClass} mt-1`} placeholder="Masalan, Ingliz tili" />
            </label>
          </div>
          <div className="text-xs font-semibold text-gray-500">Tuğilgan kuni <span className="text-red-500">*</span></div>
          <BirthDateInput required value={child.birthDate} onChange={(iso) => update(i, { birthDate: iso })} inputClassName={`${inputClass} text-center`} />
        </div>
      ))}
      {children.length < 5 && <button type="button" className={secondaryButton} onClick={() => setChildren((l) => [...l, emptyChild()])}><Plus size={15} /> Aka-uka yoki egizak qöşiş</button>}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-xs font-semibold text-gray-500">Telefon <span className="text-red-500">*</span>
          <PhoneInput required value={phone} onChange={setPhone} className={`${inputClass} mt-1`} aria-label="Telefon" />
        </label>
        <label className="text-xs font-semibold text-gray-500">Qöşimça telefon (ixtiyoriy)
          <PhoneInput value={extraPhone} onChange={setExtraPhone} className={`${inputClass} mt-1`} aria-label="Qöşimça telefon" />
        </label>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>Saqlaş</button>
    </Dialog>
  );
}
