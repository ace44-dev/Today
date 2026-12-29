import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Copy, GraduationCap, KeyRound, Pencil, Plus, Power } from "lucide-react";
import FilialTag from "../components/FilialTag";
import { copyText } from "../lib/copyText";
import { getStaffUsersPage, resetStaffPassword, updateStaffUser, type StaffUser } from "../services/api";
import { getFilials, getMyFilials, type FilialFull, type FilialLite } from "../services/filialApi";
import { assetUrl, uploadFile } from "../services/siteApi";
import { CreateUserDialog } from "./UsersPage";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

type Created = { fullName: string; email: string; password: string };

const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase();

function CopyLine({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
        <div className="select-all break-all font-mono text-base font-bold text-gray-900">{value}</div>
      </div>
      <button type="button" className={secondaryButton} onClick={() => void copyText(value).then((ok) => { setDone(ok); window.setTimeout(() => setDone(false), 2000); })}>
        {done ? <><Check size={15} /> Nusxalandi</> : <><Copy size={15} /> Nusxa</>}
      </button>
    </div>
  );
}

/** Öqituvçilar: faqat öqituvçi hisobi — login (email), parol va rasm. Guruh, öquvçi va dars rejasi öz bölimlarida. */
export default function TeachersPage() {
  const [teachers, setTeachers] = useState<StaffUser[] | null>(null);
  const [filials, setFilials] = useState<FilialLite[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [fullFilials, setFullFilials] = useState<FilialFull[]>([]);
  const [created, setCreated] = useState<Created | null>(null);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [edit, setEdit] = useState({ fullName: "", email: "", phone: "", filialId: "" });
  const [editError, setEditError] = useState("");

  const load = useCallback(async () => {
    try {
      setTeachers((await getStaffUsersPage({ page: 1, pageSize: 100, role: "teacher" })).items);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Öqituvçilarni yuklab bölmadi.");
      setTeachers([]);
    }
  }, []);

  useEffect(() => {
    void load();
    getMyFilials().then(setFilials).catch(() => undefined);
    getFilials().then((list) => setFullFilials(list.filter((item) => item.isActive))).catch(() => undefined);
  }, [load]);

  async function act(teacher: StaffUser, action: "password" | "toggle" | "photo", photo?: string) {
    setBusy(teacher.id);
    setError("");
    try {
      if (action === "password") {
        const result = await resetStaffPassword(teacher.id);
        setCreated({ fullName: teacher.fullName, email: result.email, password: result.password });
      } else if (action === "toggle") {
        await updateStaffUser(teacher.id, { isActive: !teacher.isActive });
      } else {
        await updateStaffUser(teacher.id, { avatarUrl: photo ?? "" } as never);
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Amal bajarilmadi.");
    } finally {
      setBusy(null);
    }
  }

  const needFilial = filials.length > 1;

  function startEdit(teacher: StaffUser) {
    setEdit({ fullName: teacher.fullName, email: teacher.email, phone: teacher.phone ?? "", filialId: teacher.filialId ? String(teacher.filialId) : "" });
    setEditError("");
    setEditing(teacher);
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    setBusy(editing.id);
    setEditError("");
    try {
      // Faqat o'zgargan maydonlar yuboriladi: o'zgarmagan filial yoki email serverda tekshiruvga tushmaydi.
      const changes: Parameters<typeof updateStaffUser>[1] = {};
      if (edit.fullName.trim() !== editing.fullName) changes.fullName = edit.fullName.trim();
      if (edit.email.trim().toLowerCase() !== editing.email) changes.email = edit.email.trim().toLowerCase();
      if (edit.phone.trim() !== (editing.phone ?? "")) changes.phone = edit.phone.trim();
      if (edit.filialId && Number(edit.filialId) !== editing.filialId) changes.filialId = Number(edit.filialId);
      if (Object.keys(changes).length > 0) await updateStaffUser(editing.id, changes);
      setEditing(null);
      await load();
    } catch (cause) {
      setEditError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader icon={<GraduationCap className="h-5 w-5" />} title="Öqituvçilar" description="Öqituvçi hisobi: login, parol, fan va rasm. Guruh va öquvçilar öz bölimlarida."
        actions={<button type="button" className={primaryButton} onClick={() => setAdding(true)}><Plus size={16} /> Yangi öqituvçi</button>} />
      <ErrorNote message={error} />

      <div>
        <section className="rounded-2xl border border-gray-200 bg-white">
          {!teachers ? (
            <p className="p-8 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</p>
          ) : teachers.length === 0 ? (
            <EmptyState icon={<GraduationCap className="h-8 w-8" />} title="Öqituvçi yöq" text="Ongdagi formadan birinçi öqituvçini qöşing." />
          ) : (
            <ul className="divide-y divide-gray-100">
              {teachers.map((teacher) => (
                <li key={teacher.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  {teacher.avatarUrl
                    ? <img src={assetUrl(teacher.avatarUrl)} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-xl border border-gray-200 object-cover" />
                    : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-green-100 text-sm font-bold text-green-800" aria-hidden="true">{initials(teacher.fullName)}</span>}
                  <div className="min-w-[15rem] flex-1">
                    <p className="truncate text-sm font-semibold text-gray-900"><FilialTag id={teacher.filialId} />{teacher.fullName}</p>
                    <p className="truncate text-xs text-gray-500">{teacher.email}{teacher.phone ? ` · ${teacher.phone}` : ""}</p>
                    <p className="text-xs text-gray-400">{teacher.filialName ?? "Filialsiz"} · {teacher.lastLoginAt ? `kirgan: ${teacher.lastLoginAt.slice(0, 10).split("-").reverse().join(".")}` : "hali kirmagan"}</p>
                  </div>
                  {!teacher.isActive && <Badge className="bg-gray-100 text-gray-600">Faol emas</Badge>}
                  <label className={`${secondaryButton} cursor-pointer`}>
                    Rasm
                    <PhotoPicker onPick={(url) => void act(teacher, "photo", url)} />
                  </label>
                  <button type="button" className={secondaryButton} disabled={busy === teacher.id} onClick={() => startEdit(teacher)} title="Ism, login, telefon va filialni tuzatish">
                    <Pencil size={15} /> Tahrirlaş
                  </button>
                  <button type="button" className={secondaryButton} disabled={busy === teacher.id} onClick={() => void act(teacher, "password")} title="Yangi parol yaratish">
                    <KeyRound size={15} /> Parol
                  </button>
                  <button type="button" className={secondaryButton} disabled={busy === teacher.id} onClick={() => void act(teacher, "toggle")}>
                    <Power size={15} /> {teacher.isActive ? "Öçiriş" : "Yoqiş"}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

      </div>

      {adding && <CreateUserDialog initialRole="teacher" filials={fullFilials} onClose={() => setAdding(false)} onCreated={() => { setAdding(false); void load(); }} />}

      {editing && (
        <Dialog title="Öqituvçini tahrirlaş" description={editing.fullName} onClose={() => setEditing(null)} onSubmit={(event) => void saveEdit(event)}>
          <div className="space-y-3">
            <ErrorNote message={editError} />
            <label className="block text-sm font-semibold text-gray-700">Ism-familiya
              <input className={`mt-1.5 ${inputClass}`} required minLength={3} maxLength={150} value={edit.fullName} onChange={(event) => setEdit({ ...edit, fullName: event.target.value })} />
            </label>
            <label className="block text-sm font-semibold text-gray-700">Login (email)
              <input className={`mt-1.5 ${inputClass}`} required type="email" value={edit.email} onChange={(event) => setEdit({ ...edit, email: event.target.value })} autoComplete="off" />
              <span className="mt-1 block text-xs font-normal text-gray-500">Login özgarsa, öqituvçi yangi login bilan kiradi; parol o‘zgarmaydi.</span>
            </label>
            <label className="block text-sm font-semibold text-gray-700">Telefon
              <input className={`mt-1.5 ${inputClass}`} value={edit.phone} onChange={(event) => setEdit({ ...edit, phone: event.target.value })} placeholder="+998 90 123 45 67" />
            </label>
            {needFilial && (
              <label className="block text-sm font-semibold text-gray-700">Filial
                <select className={`mt-1.5 ${inputClass}`} required value={edit.filialId} onChange={(event) => setEdit({ ...edit, filialId: event.target.value })}>
                  <option value="">Filialni tanlang</option>
                  {filials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButton} onClick={() => setEditing(null)}>Bekor qilış</button>
              <button type="submit" className={primaryButton} disabled={busy === editing.id || edit.fullName.trim().length < 3 || !edit.email.trim()}>{busy === editing.id ? "Saqlanmoqda…" : "Saqlaş"}</button>
            </div>
          </div>
        </Dialog>
      )}

      {created && (
        <Dialog title={created.fullName} description="Öqituvçi paneliga kiriş ma’lumotlari" onClose={() => setCreated(null)}>
          <div className="space-y-3">
            <CopyLine label="Login" value={created.email} />
            <CopyLine label="Parol" value={created.password} />
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Parol <b>faqat hozir</b> körinadi. Öqituvçiga hozir bering; yöqotilsa, ro‘yxatdan “Parol” bilan yangisini yarating.</p>
            <div className="flex justify-end"><button type="button" className={primaryButton} onClick={() => setCreated(null)}>Tayyor</button></div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

/** Ro'yxatdagi "Rasm" tugmasi uchun yashirin fayl tanlagich: rasm yuklab, yo'lini qaytaradi. */
function PhotoPicker({ onPick }: { onPick: (url: string) => void }) {
  return (
    <input
      type="file"
      accept="image/jpeg,image/png,image/webp"
      className="sr-only"
      aria-label="Rasm tanlash"
      onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        try {
          onPick((await uploadFile("image", file)).url);
        } catch { /* yuklanmadi: rasm o'zgarmaydi */ }
      }}
    />
  );
}
