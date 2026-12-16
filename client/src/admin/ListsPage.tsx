import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, ListChecks, Pencil, Plus } from "lucide-react";
import { createPaymentMethod, getCoursePrices, saveCoursePrices, updatePaymentMethod, type CoursePrice, type PaymentMethodItem } from "../services/academicApi";
import MoneyInput from "../components/MoneyInput";
import { refreshPaymentMethods, usePaymentMethods } from "../lib/paymentMethods";
import { getAdminUser } from "../services/auth";
import { PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";

const LABEL_MAX = 30;

/**
 * "Ro'yxatlar": tizimdagi qo'lda to'ldiriladigan ro'yxatlar bir joyda. Hozircha faqat to'lov usullari.
 * Qo'shish: superadmin va buxgalter. Nomini o'zgartirish va yashirish: faqat superadmin
 * (yashirilgan usul yangi to'lovda tanlanmaydi, eski to'lovlarda nomi saqlanadi).
 */
export default function ListsPage() {
  const { methods } = usePaymentMethods();
  const isOwner = getAdminUser()?.role === "superadmin";
  const [label, setLabel] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await refreshPaymentMethods();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Saqlanmadi");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    const name = label.trim();
    if (name.length < 2) return setError("Nomi kamida 2 ta belgi bo‘lsin");
    if (await run(() => createPaymentMethod(name))) setLabel("");
  }

  async function rename(method: PaymentMethodItem) {
    const name = draft.trim();
    if (name.length < 2) return setError("Nomi kamida 2 ta belgi bo‘lsin");
    if (name === method.label) return setEditing(null);
    if (await run(() => updatePaymentMethod(method.key, { label: name }))) setEditing(null);
  }

  const activeCount = methods.filter(method => method.active).length;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ListChecks className="h-5 w-5" />}
        title="Ro‘yxatlar"
        description="Kurs narxlari va to‘lov usullari."
      />

      <CoursePrices canEdit={isOwner} />

      <section className="max-w-2xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-gray-900">To‘lov usullari</h3>
        <p className="mt-1 text-sm text-gray-500">
          To‘lov qabul qilganda shu ro‘yxatdan tanlanadi. Usul o‘chirilmaydi, faqat yashiriladi — eski to‘lovlarda nomi qoladi.
        </p>

        <form onSubmit={add} className="mt-4 flex flex-wrap items-center gap-2">
          <input
            className={`${inputClass} max-w-xs`}
            value={label}
            maxLength={LABEL_MAX}
            placeholder="Yangi usul (masalan: Payme)"
            onChange={event => setLabel(event.target.value)}
          />
          <button type="submit" className={primaryButton} disabled={busy || !label.trim()}>
            <Plus className="h-4 w-4" /> Qo‘shish
          </button>
        </form>
        {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}

        <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
          {methods.map(method => {
            const onlyActive = method.active && activeCount <= 1;
            return (
              <li key={method.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {editing === method.key ? (
                  <form
                    className="flex flex-1 flex-wrap items-center gap-2"
                    onSubmit={event => { event.preventDefault(); void rename(method); }}
                  >
                    <input
                      autoFocus
                      className={`${inputClass} max-w-xs`}
                      value={draft}
                      maxLength={LABEL_MAX}
                      onChange={event => setDraft(event.target.value)}
                    />
                    <button type="submit" className={primaryButton} disabled={busy}>Saqlash</button>
                    <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Bekor</button>
                  </form>
                ) : (
                  <>
                    <span className={`min-w-0 flex-1 truncate text-sm font-medium ${method.active ? "text-gray-900" : "text-gray-400 line-through"}`}>
                      {method.label}
                    </span>
                    {!method.active && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-500">Yashirin</span>}
                    {isOwner && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          className={secondaryButton}
                          onClick={() => { setEditing(method.key); setDraft(method.label); setError(""); }}
                        >
                          <Pencil className="h-4 w-4" /> Nomi
                        </button>
                        <button
                          type="button"
                          className={secondaryButton}
                          disabled={busy || onlyActive}
                          title={onlyActive ? "Kamida bitta usul faol bo‘lishi kerak" : undefined}
                          onClick={() => void run(() => updatePaymentMethod(method.key, { active: !method.active }))}
                        >
                          {method.active ? <><EyeOff className="h-4 w-4" /> Yashirish</> : <><Eye className="h-4 w-4" /> Ko‘rsatish</>}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </li>
            );
          })}
          {methods.length === 0 && <li className="px-4 py-6 text-center text-sm text-gray-500">Yuklanmoqda…</li>}
        </ul>
        {!isOwner && <p className="mt-3 text-xs text-gray-500">Nomini o‘zgartirish va yashirishni faqat superadmin qila oladi.</p>}
      </section>
    </div>
  );
}

/** Kurslarning oylik narxi: superadmin belgilaydi; suhbatda "Kelishildi" oynasida narx shundan taklif qilinadi. */
function CoursePrices({ canEdit }: { canEdit: boolean }) {
  const [rows, setRows] = useState<CoursePrice[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getCoursePrices()
      .then((items) => { setRows(items); setDraft(Object.fromEntries(items.map((item) => [item.course, String(item.price || "")]))); })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Narxlarni yuklab bo‘lmadi."));
  }, []);

  const changed = rows?.filter((row) => Number(draft[row.course] || 0) !== row.price) ?? [];

  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const items = changed.map((row) => ({ course: row.course, price: Number(draft[row.course] || 0) }));
      const next = await saveCoursePrices(items);
      setRows(next);
      setSaved(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlanmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="max-w-2xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-semibold text-gray-900">Kurs narxlari</h3>
      <p className="mt-1 text-sm text-gray-500">Oylik narx (so‘m). Suhbatda o‘quvchi kursiga qarab narx shu yerdan taklif qilinadi, moliyachi o‘zgartira oladi.</p>
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}
      {!rows ? (
        !error && <p className="mt-4 text-sm text-gray-500">Yuklanmoqda…</p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
            {rows.map((row) => (
              <li key={row.course} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">{row.course}</span>
                {canEdit ? (
                  <MoneyInput
                    value={draft[row.course] ?? ""}
                    onChange={(event) => { setDraft((current) => ({ ...current, [row.course]: event.target.value })); setSaved(false); }}
                    placeholder="0"
                    className={`${inputClass} w-40 text-right`}
                    aria-label={`${row.course} narxi`}
                  />
                ) : (
                  <span className="text-sm tabular-nums text-gray-700">{row.price > 0 ? money(row.price) : "—"}</span>
                )}
              </li>
            ))}
          </ul>
          {canEdit ? (
            <div className="mt-4 flex items-center gap-3">
              <button type="button" className={primaryButton} onClick={() => void save()} disabled={busy || changed.length === 0}>
                {busy ? "Saqlanmoqda…" : "Narxlarni saqlash"}
              </button>
              {saved && <span className="text-sm text-green-700">Saqlandi</span>}
            </div>
          ) : (
            <p className="mt-3 text-xs text-gray-500">Narxni faqat superadmin o‘zgartiradi.</p>
          )}
        </>
      )}
    </section>
  );
}
