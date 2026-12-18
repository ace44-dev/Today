import { useState, type FormEvent } from "react";
import { Eye, EyeOff, ListChecks, Pencil, Plus } from "lucide-react";
import { createPaymentMethod, updatePaymentMethod, type PaymentMethodItem } from "../services/academicApi";
import { refreshPaymentMethods, usePaymentMethods } from "../lib/paymentMethods";
import { getAdminUser } from "../services/auth";
import CourseCatalogSection from "./CourseCatalogSection";
import FilialsSection from "./FilialsSection";
import { PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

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
    if (name.length < 2) return setError("Nomi kamida 2 ta belgi bölsin");
    if (await run(() => createPaymentMethod(name))) setLabel("");
  }

  async function rename(method: PaymentMethodItem) {
    const name = draft.trim();
    if (name.length < 2) return setError("Nomi kamida 2 ta belgi bölsin");
    if (name === method.label) return setEditing(null);
    if (await run(() => updatePaymentMethod(method.key, { label: name }))) setEditing(null);
  }

  const activeCount = methods.filter(method => method.active).length;

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<ListChecks className="h-5 w-5" />}
        title="Röyxatlar"
        description={isOwner ? "Filiallar, kurs narxlari va tölov usullari." : "Kurs narxlari va tölov usullari."}
      />

      {isOwner && <FilialsSection />}

      <CourseCatalogSection canEdit={isOwner} />

      <section className="max-w-2xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-gray-900">Tölov usullari</h3>
        <p className="mt-1 text-sm text-gray-500">
          Tölov qabul qilganda şu röyxatdan tanlanadi. Usul öçirilmaydi, faqat yaşiriladi — eski tölovlarda nomi qoladi.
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
            <Plus className="h-4 w-4" /> Qöşiş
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
                    <button type="submit" className={primaryButton} disabled={busy}>Saqlaş</button>
                    <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Bekor</button>
                  </form>
                ) : (
                  <>
                    <span className={`min-w-0 flex-1 truncate text-sm font-medium ${method.active ? "text-gray-900" : "text-gray-400 line-through"}`}>
                      {method.label}
                    </span>
                    {!method.active && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-500">Yaşirin</span>}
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
                          title={onlyActive ? "Kamida bitta usul faol bölişi kerak" : undefined}
                          onClick={() => void run(() => updatePaymentMethod(method.key, { active: !method.active }))}
                        >
                          {method.active ? <><EyeOff className="h-4 w-4" /> Yaşiriş</> : <><Eye className="h-4 w-4" /> Körsatiş</>}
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
        {!isOwner && <p className="mt-3 text-xs text-gray-500">Nomini özgartiriş va yashirishni faqat superadmin qila oladi.</p>}
      </section>
    </div>
  );
}

