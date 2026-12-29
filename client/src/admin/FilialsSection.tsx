import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MapPin, Pencil, Plus } from "lucide-react";
import { createFilial, getFilials, updateFilial, type FilialFull } from "../services/filialApi";
import { inputClass, primaryButton, secondaryButton } from "./ui";

/** Superadmin "Röyxatlar"da filiallarni qöşadi, nomi va manzilini özgartiradi, faolsizlantiradi. */
export default function FilialsSection() {
  const [items, setItems] = useState<FilialFull[] | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftAddress, setDraftAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setItems(await getFilials());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Filiallarni yuklab bölmadi.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await action();
      await load();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlanmadi.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) return setError("Filial nomi kamida 2 ta belgi bölsin.");
    if (await run(() => createFilial({ name: name.trim(), address: address.trim() || undefined }))) {
      setName("");
      setAddress("");
    }
  }

  async function save(item: FilialFull) {
    if (draftName.trim().length < 2) return setError("Filial nomi kamida 2 ta belgi bölsin.");
    if (await run(() => updateFilial(item.id, { name: draftName.trim(), address: draftAddress.trim() }))) setEditing(null);
  }

  return (
    <section className="max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h3 className="flex items-center gap-2 text-base font-semibold text-gray-900"><MapPin className="h-4 w-4 text-green-700" /> Filiallar</h3>
      <p className="mt-1 text-sm text-gray-500">
        Xodimlar bitta filialga biriktiriladi va faqat shu filial ma’lumotini köradi. Filialda faol xodim bölsa, uni öçirib bölmaydi.
      </p>

      <form onSubmit={add} className="mt-4 flex flex-wrap items-center gap-2">
        <input className={`${inputClass} max-w-[14rem]`} value={name} maxLength={80} placeholder="Yangi filial nomi" onChange={(event) => setName(event.target.value)} />
        <input className={`${inputClass} max-w-xs`} value={address} maxLength={200} placeholder="Manzil (ixtiyoriy)" onChange={(event) => setAddress(event.target.value)} />
        <button type="submit" className={primaryButton} disabled={busy || !name.trim()}><Plus className="h-4 w-4" /> Qöşiş</button>
      </form>
      {error && <p className="mt-2 text-sm text-red-600" role="alert">{error}</p>}

      <ul className="mt-4 divide-y divide-gray-100 rounded-xl border border-gray-200">
        {items === null && <li className="px-4 py-6 text-center text-sm text-gray-500">Yuklanmoqda…</li>}
        {items?.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
            {editing === item.id ? (
              <form className="flex flex-1 flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void save(item); }}>
                <input autoFocus className={`${inputClass} max-w-[14rem]`} value={draftName} maxLength={80} onChange={(event) => setDraftName(event.target.value)} />
                <input className={`${inputClass} max-w-xs`} value={draftAddress} maxLength={200} placeholder="Manzil" onChange={(event) => setDraftAddress(event.target.value)} />
                <button type="submit" className={primaryButton} disabled={busy}>Saqlaş</button>
                <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Bekor</button>
              </form>
            ) : (
              <>
                <div className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-medium ${item.isActive ? "text-gray-900" : "text-gray-400 line-through"}`}>{item.name}</span>
                  <span className="block truncate text-xs text-gray-500">
                    {item.address || "Manzil kiritilmagan"} · {item.staffCount + item.lawyerCount} xodim · {item.groupCount} guruh
                  </span>
                </div>
                {!item.isActive && <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-500">Faol emas</span>}
                <div className="flex items-center gap-1.5">
                  <button type="button" className={secondaryButton} onClick={() => { setEditing(item.id); setDraftName(item.name); setDraftAddress(item.address ?? ""); setError(""); }}>
                    <Pencil className="h-4 w-4" /> Tahrir
                  </button>
                  <button type="button" role="switch" aria-checked={item.hostsExams} className={secondaryButton} disabled={busy}
                    title="Kirish imtihoni şu filialda ötkaziladimi" onClick={() => void run(() => updateFilial(item.id, { hostsExams: !item.hostsExams }))}>
                    <span aria-hidden="true" className={`relative inline-block h-5 w-9 rounded-full transition ${item.hostsExams ? "bg-green-600" : "bg-gray-300"}`}>
                      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${item.hostsExams ? "left-[18px]" : "left-0.5"}`} />
                    </span>
                    Imtihon ötadi
                  </button>
                  <button type="button" className={secondaryButton} disabled={busy} onClick={() => void run(() => updateFilial(item.id, { isActive: !item.isActive }))}>
                    {item.isActive ? "Faolsizlantiriş" : "Faollaştiriş"}
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
