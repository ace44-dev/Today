import { displayPhone } from "../lib/phone";
import { levelName } from "../qabul/levels";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { getCoursePrices } from "../services/academicApi";
import { Check, Handshake, Phone, Sparkles, UsersRound, X } from "lucide-react";
import {
  decideDeal,
  markStudentDataWrong,
  getDealCounts,
  getDealsPage,
  type DealCounts,
  type DealStatus,
  type Student,
} from "../services/api";
import { formatIsoDate } from "../services/dates";
import { ErrorNote } from "./studentUi";
import MoneyInput from "../components/MoneyInput";
import {
  discountAmount, LESSONS_PER_MONTH, localToday, quoteFirstMonth, type DiscountMode,
} from "../lib/dealPricing";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";
import { Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { AssignGroupDialog } from "./StudentsPage";
import DayInput from "../components/DayInput";

type Mode = "accountant" | "manager";

const TABS: Record<Mode, { value: DealStatus; label: string }[]> = {
  accountant: [
    { value: "pending", label: "Moliyaçi bilan suhbat kutmoqda" },
    { value: "agreed", label: "Kelişilgan" },
    { value: "declined", label: "Rad etilgan" },
  ],
  manager: [
    { value: "agreed", label: "Guruh kutmoqda" },
    { value: "pending", label: "Moliyaçi bilan suhbat kutmoqda" },
    { value: "declined", label: "Rad etilgan" },
  ],
};

const EMPTY: Record<DealStatus, string> = {
  pending: "Moliyaçi bilan suhbat kutayotgan öquvçi yöq. Imtihondan ötganlar şu yerda paydo böladi.",
  agreed: "Guruh kutayotgan öquvçi yöq.",
  declined: "Rad etilgan öquvçi yöq.",
};

function resultText(student: Student) {
  if (student.testResults.length === 0) return "Natija yöq";
  return student.testResults.map((item) => `${item.subject}: ${levelName(item.subject, item.reached_level)} (${item.score}/${item.total})`).join(" · ");
}

/** Imtihondan keyingi bosqich: moliyachi kelishadi, menejer kelishilganlarni guruhga qo'yadi. */
export default function DealsPage({ mode }: { mode: Mode }) {
  const tabs = TABS[mode];
  const [tab, setTab] = useState<DealStatus>(tabs[0].value);
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState<DealCounts | null>(null);
  const [deciding, setDeciding] = useState<{ student: Student; decision: "agreed" | "declined" } | null>(null);
  const [assigning, setAssigning] = useState<Student | null>(null);
  const [wrongData, setWrongData] = useState<Student | null>(null);
  const search = useDebounced(query.trim());

  const list = usePagedList<Student>(
    (page, pageSize) => getDealsPage({ deal: tab, q: search, page, pageSize }),
    [tab, search],
  );
  const { items, loading, error, total } = list;

  const loadCounts = useCallback(async () => {
    try {
      setCounts(await getDealCounts());
    } catch {
      /* hisoblagichlar ixtiyoriy */
    }
  }, []);
  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const changed = () => {
    void loadCounts();
    list.reload();
  };

  return (
    <div className="admin-page">
      <PageHeader
        icon={<Handshake size={24} />}
        title={mode === "accountant" ? "Narx suhbati (moliyaçi)" : "Guruhga qöyiş"}
        description={
          mode === "accountant"
            ? "Imtihondan ötgan öquvçilar bilan kurs narxlari haqida kelişing. Guruhga qöyişni menejer bajaradi."
            : "Moliyaçi kelişgan öquvçilarni guruhga qöying."
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          {tabs.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${tab === item.value ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              {item.label}
              <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${tab === item.value ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"}`}>{counts?.[item.value] ?? "–"}</span>
            </button>
          ))}
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="Ism yoki telefon" label="Ism yoki telefon böyiça qidiriş" className="min-w-60 md:w-80" />
      </div>
      <ErrorNote message={error} />

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && items.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : items.length === 0 ? (
          <EmptyState icon={<Handshake size={30} />} title={search ? "Heç narsa topilmadi" : "Röyxat böş"} text={search ? "Qidiruvni özgartirib köring." : EMPTY[tab]} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {items.map((student) => (
              <li key={student.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-gray-900">{student.fullName}</b>
                    {student.grade && <Badge className="bg-gray-100 text-gray-600">{student.grade}</Badge>}
                    {tab === "agreed" && <Badge className="bg-green-100 text-green-800">Kelişildi</Badge>}
                    {tab === "declined" && <Badge className="bg-red-100 text-red-700">Rad etilgan</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-gray-700">{resultText(student)}</p>
                  {student.courses.length > 0 && <p className="mt-0.5 text-xs text-gray-500">Tanlagan kurslar: {student.courses.join(", ")}</p>}
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1"><Phone size={12} />{displayPhone(student.phone1) || "—"}</span>
                    {student.fatherPhone && <span>Ota: {student.fatherPhone}</span>}
                    {student.motherPhone && <span>Ona: {student.motherPhone}</span>}
                  </p>
                  {tab === "agreed" && student.dealMonthly != null && (
                    <p className="mt-1 text-sm font-semibold text-green-800">
                      Oyiga {money(student.dealMonthly)}
                      {student.dealPrice != null && student.dealPrice !== student.dealMonthly && (
                        <span className="font-medium text-gray-500"> (narx {money(student.dealPrice)}, chegirma {student.dealDiscountType === "percent" ? `${student.dealDiscountValue}%` : `${money(student.dealDiscountValue ?? 0)}`})</span>
                      )}
                      {student.dealFirstMonth != null && <span className="font-medium text-gray-600"> · birinçi oy {money(student.dealFirstMonth)}</span>}
                    </p>
                  )}
                  {student.dataWrongAt && (
                    <p className="mt-1 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700">
                      Ma’lumot noto‘g‘ri: {student.dataWrongNote}
                      {student.dataWrongKpi ? ` · menejerdan ${money(student.dataWrongKpi)} KPI qaytarib olindi` : ""}
                    </p>
                  )}
                  {tab !== "pending" && (student.dealNote || student.dealByName) && (
                    <p className="mt-1 text-xs text-gray-600">
                      {student.dealByName ? `${student.dealByName}` : "Moliyaçi"}
                      {student.dealAt ? `, ${formatIsoDate(student.dealAt.slice(0, 10))}` : ""}
                      {student.dealNote ? `: ${student.dealNote}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {mode === "accountant" && tab !== "agreed" && (
                    <button type="button" className={primaryButton} onClick={() => setDeciding({ student, decision: "agreed" })}><Check size={16} /> Kelişildi</button>
                  )}
                  {mode === "accountant" && tab !== "declined" && !student.dataWrongAt && student.status !== "grouped" && (
                    <button type="button" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-red-200 bg-red-50 px-3 text-sm font-semibold text-red-700 hover:bg-red-100" onClick={() => setWrongData(student)}>Ma’lumot noto‘g‘ri</button>
                  )}
                  {mode === "accountant" && tab !== "declined" && (
                    <button type="button" className={secondaryButton} onClick={() => setDeciding({ student, decision: "declined" })}><X size={16} /> Rad etdi</button>
                  )}
                  {mode === "manager" && (
                    <button type="button" className={tab === "agreed" ? primaryButton : secondaryButton} onClick={() => setAssigning(student)}><UsersRound size={16} /> Guruhga qöyiş</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {deciding && (
        <DecisionDialog
          key={deciding.student.id + deciding.decision}
          student={deciding.student}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onSaved={() => {
            setDeciding(null);
            changed();
          }}
        />
      )}
      {wrongData && (
        <DataWrongDialog
          student={wrongData}
          onClose={() => setWrongData(null)}
          onSaved={() => {
            setWrongData(null);
            changed();
          }}
        />
      )}
      {assigning && (
        <AssignGroupDialog
          student={assigning}
          onClose={() => setAssigning(null)}
          onChanged={changed}
        />
      )}
    </div>
  );
}


function DataWrongDialog({ student, onClose, onSaved }: { student: Student; onClose: () => void; onSaved: () => void }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await markStudentDataWrong(student.id, note.trim());
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title="Ma’lumot noto‘g‘ri" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-gray-600">
          <b>{student.fullName}</b> anketasidagi ma’lumot noto‘g‘ri bölsa, anketani töldirgan menejerga berilgan KPI qaytarib olinadi va unga sabab bilan xabar boradi.
        </p>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-gray-700">Nima noto‘g‘ri?</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={300} required minLength={3} className={`${inputClass} h-auto py-2`} placeholder="Masalan: telefon raqami xato, ota-ona boshqa raqam berdi" />
        </label>
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
          <button type="submit" disabled={saving || note.trim().length < 3} className={primaryButton}>{saving ? "Saqlanmoqda…" : "KPI’ni qaytarib oliş"}</button>
        </div>
      </form>
    </Dialog>
  );
}

function DecisionDialog({ student, decision, onClose, onSaved }: { student: Student; decision: "agreed" | "declined"; onClose: () => void; onSaved: () => void }) {
  const [note, setNote] = useState("");
  const [discountMode, setDiscountMode] = useState<DiscountMode>("none");
  const [discountValue, setDiscountValue] = useState("");
  const [startDate, setStartDate] = useState(localToday());
  const [firstMonth, setFirstMonth] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const declined = decision === "declined";
  const [price, setPrice] = useState(0);
  const [priceLoaded, setPriceLoaded] = useState(false);

  // Kurs narxi superadmin belgilagan (Ro'yxatlar): moliyachi o'zgartirmaydi, faqat chegirma beradi.
  useEffect(() => {
    if (declined) return;
    let alive = true;
    getCoursePrices()
      .then((items) => {
        if (!alive) return;
        setPrice(items.filter((item) => student.courses.includes(item.course)).reduce((sum, item) => sum + item.price, 0));
        setPriceLoaded(true);
      })
      .catch(() => { if (alive) setPriceLoaded(true); });
    return () => { alive = false; };
  }, [declined, student.courses]);

  const priceNumber = price;
  const discountNumber = Number(discountValue) || 0;
  const discount = discountAmount(priceNumber, discountMode, discountNumber);
  const monthly = Math.max(priceNumber - discount, 0);
  const quote = quoteFirstMonth(monthly, startDate);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (declined && note.trim().length < 3) return setError("Rad etiş sababini yozing.");
    if (!declined) {
      if (priceNumber <= 0) return setError("Kurs narxi belgilanmagan. Yoshulli Röyxatlarda narx qöyişi kerak.");
      if (discountMode === "percent" && discountNumber > 100) return setError("Chegirma 100% dan oşmasin.");
      if (discount > priceNumber || monthly <= 0) return setError("Chegirma oylik narxdan kichik bölişi kerak.");
      if (!startDate) return setError("Dars boshlanadigan sanani kiriting.");
      if (firstMonth === "") return setError("Birinçi oy summasini kiriting yoki taklifni qöllang.");
      if (Number(firstMonth) > monthly) return setError("Birinçi oy summasi oylik narxdan oşmasin.");
    }
    setSaving(true);
    setError("");
    try {
      await decideDeal(student.id, declined
        ? { decision, note: note.trim() }
        : {
            decision, startDate, firstMonth: Number(firstMonth),
            ...(discountMode !== "none" && discountNumber > 0 ? { discountType: discountMode, discountValue: discountNumber } : {}),
          });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={declined ? "Rad etiş" : "Kelişildi"}
      description={student.fullName}
      wide={!declined}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
    >
      <ErrorNote message={error} />
      {!declined && (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
            <span className="text-sm font-semibold text-gray-700">Kurs narxi (oyiga)</span>
            {!priceLoaded ? (
              <span className="text-sm text-gray-500">Yuklanmoqda…</span>
            ) : priceNumber > 0 ? (
              <b className="text-lg text-gray-900">{money(priceNumber)}</b>
            ) : (
              <span className="text-sm font-semibold text-red-600">Narx belgilanmagan. Yoshulliga ayting (Röyxatlar)</span>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-gray-700">Chegirma</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5" role="group" aria-label="Chegirma turi">
                {([["none", "Yöq"], ["percent", "Foiz (%)"], ["sum", "Söm"]] as const).map(([mode, label]) => (
                  <button
                    type="button" key={mode} aria-pressed={discountMode === mode}
                    onClick={() => { setDiscountMode(mode); setDiscountValue(""); }}
                    className={`rounded-md px-3 py-1 text-sm font-semibold ${discountMode === mode ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}
                  >{label}</button>
                ))}
              </div>
              {discountMode === "percent" && (
                <MoneyInput decimals words={false} className={`${inputClass} w-28`} aria-label="Chegirma foizi" value={discountValue} onChange={event => setDiscountValue(event.target.value)} max={100} placeholder="10" />
              )}
              {discountMode === "sum" && (
                <MoneyInput className={`${inputClass} w-40`} aria-label="Chegirma summasi" value={discountValue} onChange={event => setDiscountValue(event.target.value)} placeholder="50,000" />
              )}
            </div>
          </div>

          <dl className="grid gap-x-4 gap-y-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm sm:grid-cols-[1fr_auto]">
            <dt className="text-gray-600">Chegirma</dt><dd className="text-right font-semibold text-gray-900">{discount > 0 ? `−${money(discount)}` : "yöq"}</dd>
            <dt className="font-semibold text-gray-800">Yakuniy oylik narx</dt><dd className="text-right text-base font-bold text-green-800">{money(monthly)}</dd>
          </dl>

          <div className="space-y-2 rounded-xl border border-gray-200 p-4">
            <label className="block text-sm font-bold text-gray-800">
              Birinçi oy summasi (söm)
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <MoneyInput wrapperClassName="flex-1" className={`${inputClass} min-w-0`} autoFocus value={firstMonth} onChange={event => setFirstMonth(event.target.value)} max={monthly || undefined} placeholder="Summani yozing" />
                <button type="button" className="inline-flex h-10 items-center gap-1.5 rounded-[10px] bg-blue-50 px-3 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50" disabled={monthly <= 0} onClick={() => setFirstMonth(String(quote.suggested))}>
                  <Sparkles size={14} /> Taklif: {money(quote.suggested)}
                </button>
              </div>
            </label>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-gray-500">
              <label className="inline-flex items-center gap-2">
                Dars boşlanadi
                <DayInput className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-sm text-gray-800" value={startDate} onChange={(v) => setStartDate(v)} />
              </label>
              <span>
                1 dars = {money(monthly).replace(" söm", "")} ÷ {String(LESSONS_PER_MONTH).replace(".", ",")} = <b className="text-gray-700">{money(Math.round(quote.perLesson))}</b>
                {" · "}{quote.remaining} dars × {money(Math.round(quote.perLesson)).replace(" söm", "")} = <b className="text-gray-700">{money(Math.round(quote.remaining * quote.perLesson))}</b>
              </span>
            </div>
          </div>
        </div>
      )}
      {declined && (
        <label className="block text-sm font-semibold text-gray-700">
          Sabab (majburiy)
          <textarea className={`${inputClass} mt-1 h-24 py-2`} maxLength={300} autoFocus placeholder="Masalan: narx töğri kelmadi" value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
      )}
      {!declined && <p className="text-xs text-gray-500">Menejerga xabar boradi, u öquvçini guruhga qöyadi.</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving || (!declined && priceNumber <= 0)}>{saving ? "Saqlanmoqda…" : declined ? "Rad etiş" : "Kelişildi"}</button>
      </div>
    </Dialog>
  );
}
