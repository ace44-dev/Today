import PhoneInput from "../components/PhoneInput";
import { displayPhone } from "../lib/phone";
import { useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw, ShieldCheck } from "lucide-react";
import {
  createStaffUser,
  resetStaffPassword,
  getStaffUsersPage,
  updateStaffUser,
  type StaffUser,
} from "../services/api";
import { getAdminUser } from "../services/auth";
import { getActiveFilial } from "../services/filialStore";
import { getFilials, type FilialFull } from "../services/filialApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import FileUpload from "./FileUpload";
import { assetUrl } from "../services/siteApi";
import { copyText } from "../lib/copyText";
import { Dialog } from "./ui";
import { ROLE_OPTIONS, roleLabel } from "./staffRoles";
import { ErrorNote, formatDate } from "./studentUi";
import { TEACHING_SUBJECTS } from './subjects';
import { dmyHm } from '../services/dates';


/** Rolga xos qisqa tavsif: filial, fan, planshet raqami, lavozim. */
const profileLine = (user: StaffUser) =>
  [user.position, user.subject && `Fan: ${user.subject}`].filter(Boolean).join(" · ");

/** Markaziy rollar filialga biriktirilmaydi; yurist bir nechta filialga, qolganlar bittasiga. */
const CENTRAL_ROLES: StaffUser["role"][] = ["superadmin", "warehouse", "publisher", "author", "hr", "head_teacher", "sales"];
const isCentral = (role: StaffUser["role"]) => CENTRAL_ROLES.includes(role);

/** Faol filiallar ro'yxati (tanlash maydonlari va filtr uchun). */
function useFilialOptions() {
  const [filials, setFilials] = useState<FilialFull[]>([]);
  useEffect(() => {
    let alive = true;
    getFilials().then((list) => alive && setFilials(list.filter((item) => item.isActive))).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return filials;
}

/** Rol almashganda xodimning hozirgi filiali yangi rolga yetadimi, yoki filial tanlash kerakmi. */
const needsFilialChoice = (user: StaffUser, role: StaffUser["role"]) =>
  !isCentral(role) && (role === "yurist" ? !(user.filialIds.length || user.filialId) : !(user.filialId || user.filialIds.length === 1));

const dateTime = (value: string | null) =>
  value ? dmyHm(new Date(value)) : "—";

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

export default function UsersPage() {
  const me = getAdminUser();
  const [actionError, setActionError] = useState("");
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<StaffUser | null>(null);
  const [editing, setEditing] = useState<{ user: StaffUser; nextRole?: StaffUser["role"] } | null>(null);
  const filials = useFilialOptions();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [filialFilter, setFilialFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<StaffUser>(
    (page, pageSize) => getStaffUsersPage({ page, pageSize, q: search, role: roleFilter, active: activeFilter, filialId: filialFilter }),
    [search, roleFilter, activeFilter, filialFilter],
  );
  const { items: users, loading, total, reload: load } = list;
  const error = actionError || list.error;
  const hasFilters = Boolean(search || roleFilter || activeFilter || filialFilter);
  // Yuqoridagi umumiy filial tanlovi bitta filialga qo'yilgan bo'lsa, ro'yxat shu filialga torayadi.
  const activeFilial = getActiveFilial();
  const scopedFilial = activeFilial && activeFilial !== "all" ? (filials.find((f) => String(f.id) === activeFilial)?.name ?? "bitta") : null;

  async function changeRole(user: StaffUser, role: StaffUser["role"]) {
    setActionError("");
    // Bitta tasodifiy bosish xodimning panelini almashtirib yubormasin.
    if (!window.confirm(`${user.fullName}: rol «${roleLabel(user.role)}» dan «${roleLabel(role)}» ga özgartirilsinmi?\nXodimning paneli va huquqlari almaşadi.`)) return;
    // Yangi rol filial talab qilsa-yu, xodimda aniq filial bo'lmasa: tahrirlash oynasida filial tanlanadi.
    if (needsFilialChoice(user, role)) {
      setEditing({ user, nextRole: role });
      return;
    }
    try {
      await updateStaffUser(user.id, { role });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Rolni özgartirib bölmadi.");
    }
  }

  async function unlock(user: StaffUser) {
    setActionError("");
    try {
      await updateStaffUser(user.id, { unlock: true });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Qulfni olib bölmadi.");
    }
  }

  async function toggleActive(user: StaffUser) {
    setActionError("");
    try {
      await updateStaffUser(user.id, { isActive: !user.isActive });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Holatni özgartirib bölmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><ShieldCheck size={24} /></span>
        <div>
          <h2>Xodimlar</h2>
          <p>Xodimlar, ularning rollari va kiriş huquqlari.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilaş
          </button>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi xodim
          </button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Ism, email yoki telefon" label="Xodimlarni qidiriş" />
        <FilterSelect label="Rol" value={roleFilter} onChange={setRoleFilter} options={ROLE_OPTIONS} />
        <FilterSelect label="Filial" value={filialFilter} onChange={setFilialFilter} options={filials.map((item) => ({ value: String(item.id), label: item.name }))} />
        <FilterSelect label="Holati" value={activeFilter} onChange={setActiveFilter} options={[{ value: "true", label: "Faol" }, { value: "false", label: "Öçirilgan" }]} />
      </div>
      {scopedFilial && (
        <p role="status" className="mb-4 rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          Yuqorida «{scopedFilial}» filiali tanlangan, şuning uçun röyxatda faqat şu filial xodimlari bor. Markaziy xodimlarni (HR, yurist, ombor va boşqalar) va boşqa filiallarni körish uçun yuqoridagi filial tanlovidan «Barçasi»ni tanlang.
        </p>
      )}

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && users.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : users.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{hasFilters ? "Heç narsa topilmadi. Filtr yoki qidiruvni özgartirib köring." : "Xodimlar hozirça yöq."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="sticky-last w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Xodim</th><th className="px-5 py-4">Rol</th><th className="px-5 py-4">Filial</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Oxirgi kiriş</th><th className="px-5 py-4">Qöşilgan</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((user) => {
                  const isMe = user.id === me?.id;
                  return (
                    <tr key={user.id} className={user.isActive ? "" : "opacity-60"}>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-4">
                        {user.avatarUrl && <img src={assetUrl(user.avatarUrl)} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-md border border-gray-200 object-cover" />}
                        <div className="min-w-0">
                        <strong className="block text-gray-900">{user.fullName}{isMe && <span className="ml-2 text-xs font-normal text-gray-400">(siz)</span>}</strong>
                        <span className="text-xs text-gray-500">{user.email}</span>
                        <span className="mt-1 block text-xs text-gray-600">{displayPhone(user.phone) || "Telefon kiritilmagan"}</span>
                        {profileLine(user) && <span className="mt-1 block text-xs text-gray-600">{profileLine(user)}</span>}
                        <button type="button" onClick={() => setEditing({ user })} className="mt-1 text-xs font-semibold text-green-700 hover:text-green-800">Tahrirlaş</button>
                        </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <select aria-label={`${user.fullName} roli`} disabled={isMe} value={user.role} onChange={(e) => void changeRole(user, e.target.value as StaffUser["role"])} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-green-500 disabled:opacity-60">
                          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-700">{user.filialName ?? <span className="text-gray-400">Markaziy</span>}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${user.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>{user.isActive ? "Faol" : "Öçirilgan"}</span>
                        {user.lockedUntil && (
                          <button type="button" onClick={() => void unlock(user)} className="mt-2 block rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100" title={`${dateTime(user.lockedUntil)} gaça bloklangan`}>Bloklangan · qulfdan çiqariş</button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-600">{dateTime(user.lastLoginAt)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-600">{formatDate(user.createdAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setResetting(user)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">Parol</button>
                          {!isMe && (
                            <button type="button" onClick={() => void toggleActive(user)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                              {user.isActive ? "Öçiriş" : "Yoqiş"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {creating && <CreateUserDialog filials={filials} onClose={() => setCreating(false)} onCreated={() => { setCreating(false); void load(); }} />}
      {resetting && <PasswordDialog user={resetting} onClose={() => setResetting(null)} />}
      {editing && <EditUserDialog user={editing.user} nextRole={editing.nextRole} filials={filials} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
    </div>
  );
}

type Profile = { position: string; filialId: string; filialIds: number[]; subject: string; avatarUrl: string };
const emptyProfile = (user?: StaffUser): Profile => ({
  position: user?.position ?? "",
  filialId: user?.filialId ? String(user.filialId) : user?.filialIds.length === 1 ? String(user.filialIds[0]) : "",
  filialIds: user?.filialIds ?? [],
  subject: user?.subject ?? "",
  avatarUrl: user?.avatarUrl ?? "",
});

/** Faqat tanlangan rolga tegishli maydonlar ko'rsatiladi. */
function ProfileFields({ role, value, onChange, filials }: { role: StaffUser["role"]; value: Profile; onChange: (next: Profile) => void; filials: FilialFull[] }) {
  const set = (patch: Partial<Profile>) => onChange({ ...value, ...patch });
  return (
    <>
      <FileUpload kind="image" label="Profil rasmi (ixtiyoriy)" value={value.avatarUrl} onChange={(url) => set({ avatarUrl: url })} aspect="aspect-square" />
      {role === "sales" ? (
        <label className="block text-sm font-semibold text-gray-700">Filial <span className="font-normal text-gray-500">(ixtiyoriy)</span>
          <select value={value.filialId} onChange={(e) => set({ filialId: e.target.value })} className={`mt-1.5 ${inputClass}`}>
            <option value="">Markaziy (hamma filial uçun)</option>
            {filials.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">Lidlar hamma sotuvçilarga umumiy. Filial faqat hisobotda sotuvçi qaysi filialniki ekanini körsatadi.</span>
        </label>
      ) : isCentral(role) ? (
        <p className="rounded-xl bg-gray-50 px-4 py-3 text-xs leading-5 text-gray-600">Bu rol markaziy: hamma filialni ko‘radi, filialga biriktirilmaydi.</p>
      ) : role === "yurist" ? (
        <fieldset className="text-sm">
          <legend className="font-semibold text-gray-700">Filiallar <span className="font-normal text-gray-500">(kamida bittasi)</span></legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {filials.map((item) => {
              const on = value.filialIds.includes(item.id);
              return (
                <label key={item.id} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2.5 font-semibold ${on ? "border-green-500 bg-green-50 text-green-800" : "border-gray-200 bg-white text-gray-700"}`}>
                  <input type="checkbox" checked={on} onChange={() => set({ filialIds: on ? value.filialIds.filter((id) => id !== item.id) : [...value.filialIds, item.id] })} />
                  {item.name}
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <label className="block text-sm font-semibold text-gray-700">Filial
          <select required value={value.filialId} onChange={(e) => set({ filialId: e.target.value })} className={`mt-1.5 ${inputClass}`}>
            <option value="">Filialni tanlang</option>
            {filials.map((item) => <option key={item.id} value={String(item.id)}>{item.name}</option>)}
          </select>
          {role === "branch" && <span className="mt-1 block text-xs font-normal text-gray-500">Kitob buyurtmalarida filial nomi shu filialdan avtomatik olinadi.</span>}
        </label>
      )}
      {role === "teacher" && (
        <label className="block text-sm font-semibold text-gray-700">Qaysi fandan dars beradi
          <select required value={value.subject} onChange={(e) => set({ subject: e.target.value })} className={`mt-1.5 ${inputClass}`}>
            <option value="">Fanni tanlang</option>
            {[...TEACHING_SUBJECTS, ...(value.subject && !(TEACHING_SUBJECTS as readonly string[]).includes(value.subject) ? [value.subject] : [])].map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">Imtihon va mashq testlari shu fan bo‘yicha chiqadi.</span>
        </label>
      )}
    </>
  );
}

const profilePayload = (role: StaffUser["role"], value: Profile) => ({
  avatarUrl: value.avatarUrl,
  ...(role === "sales" ? { filialId: Number(value.filialId) || null } : isCentral(role) ? {} : role === "yurist" ? { filialIds: value.filialIds } : { filialId: Number(value.filialId) || undefined }),
  ...(role === "teacher" ? { subject: value.subject.trim() } : {}),
});

/** Yangi parol faqat bir marta ko'rsatiladi: nusxa olib xodimga bering. */
function CredentialsView({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Login: ${email}\nParol: ${password}`;
  async function copy() {
    setCopied(await copyText(text));
  }
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Parol faqat hozir körsatiladi. Nusxa olib xodimga bering; keyin körib bölmaydi, faqat yangisini yaratiş mumkin.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
        <dt className="text-gray-500">Login</dt><dd className="break-all font-semibold text-gray-900">{email}</dd>
        <dt className="text-gray-500">Parol</dt><dd className="select-all font-mono text-base font-bold tracking-wide text-gray-900">{password}</dd>
      </dl>
      <div className="flex gap-2">
        <button type="button" onClick={() => void copy()} className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:border-green-500">{copied ? "Nusxa olindi" : "Nusxa oliş"}</button>
        <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700">Tayyor</button>
      </div>
    </div>
  );
}

/** Yangi xodim oynasi: Xodimlar va Öqituvçilar sahifasi bir xil formadan foydalanadi (fan, filial, smena shu yerda). */
export function CreateUserDialog({ onClose, onCreated, filials, initialRole = "manager" }: { onClose: () => void; onCreated: () => void; filials: FilialFull[]; initialRole?: StaffUser["role"] }) {
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffUser["role"]>(initialRole);
  const [profile, setProfile] = useState<Profile>(emptyProfile());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const result = await createStaffUser({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim() || undefined, password: password || undefined, role, ...profilePayload(role, profile) });
      if (result.generatedPassword) { setCreated({ email: result.email, password: result.generatedPassword }); setSaving(false); }
      else onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Xodimni yaratib bölmadi.");
      setSaving(false);
    }
  }

  return (
    created ? <Dialog title="Xodim yaratildi" onClose={onCreated}><CredentialsView email={created.email} password={created.password} onClose={onCreated} /></Dialog> :
    <Dialog title="Yangi xodim" onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">F.I.Ş
        <input required minLength={3} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Email (login)
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Telefon {role === "teacher" && <span className="font-normal text-gray-500">(Telegram kirişi uçun)</span>}
        <PhoneInput required={role === "teacher"} value={phone} onChange={setPhone} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Rol
        <select value={role} onChange={(e) => setRole(e.target.value as StaffUser["role"])} className={`mt-1.5 ${inputClass}`}>
          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </label>
      <ProfileFields role={role} value={profile} onChange={setProfile} filials={filials} />
      <label className="block text-sm font-semibold text-gray-700">Parol <span className="font-normal text-gray-500">(böş qoldirsangiz, tizim özi yaratadi)</span>
        <input type="password" minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="Avtomatik" className={`mt-1.5 ${inputClass}`} />
      </label>
      <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
        {saving ? "Saqlanmoqda…" : "Xodim qöşiş"}
      </button>
    </Dialog>
  );
}

function EditUserDialog({ user, nextRole, filials, onClose, onSaved }: { user: StaffUser; nextRole?: StaffUser["role"]; filials: FilialFull[]; onClose: () => void; onSaved: () => void }) {
  const role = nextRole ?? user.role;
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [profile, setProfile] = useState<Profile>(emptyProfile(user));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateStaffUser(user.id, { fullName: fullName.trim(), phone: phone.trim(), ...(nextRole ? { role: nextRole } : {}), ...profilePayload(role, profile) });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={nextRole ? `Rol: ${roleLabel(nextRole)} — ${user.email}` : `Tahrirlaş — ${user.email}`} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">F.I.Ş
        <input required minLength={3} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Telefon raqami
        <PhoneInput required={user.role === "teacher"} value={phone} onChange={setPhone} className={`mt-1.5 ${inputClass}`} />
      </label>
      {user.role === "teacher" && <p className="text-xs leading-5 text-gray-500">Öqituvçi Telegram botga şu raqamni yuborib profilini tasdiqlaydi.</p>}
      <ProfileFields role={role} value={profile} onChange={setProfile} filials={filials} />
      <p className="text-xs text-gray-500">Parol oxirgi marta almaştirilgan: {dateTime(user.passwordChangedAt)}</p>
      <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
        {saving ? "Saqlanmoqda…" : "Saqlaş"}
      </button>
    </Dialog>
  );
}

function PasswordDialog({ user, onClose }: { user: StaffUser; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [generated, setGenerated] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateStaffUser(user.id, { password });
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Parolni almaştirib bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  async function generate() {
    setSaving(true);
    setError("");
    try {
      setGenerated((await resetStaffPassword(user.id)).password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Parol yaratib bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={`Yangi parol — ${user.fullName}`} onClose={onClose} onSubmit={generated || done ? undefined : submit}>
      <ErrorNote message={error} />
      {generated ? (
        <CredentialsView email={user.email} password={generated} onClose={onClose} />
      ) : done ? (
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">Parol almaştirildi ({roleLabel(user.role)}).</p>
      ) : (
        <>
          <button type="button" disabled={saving} onClick={() => void generate()} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
            {saving ? "Yaratilmoqda…" : "Tizim yangi parol yaratsin"}
          </button>
          <p className="text-center text-xs text-gray-500">yoki özingiz yozing</p>
          <label className="block text-sm font-semibold text-gray-700">Yangi parol (kamida 8 belgi)
            <input type="password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className={`mt-1.5 ${inputClass}`} />
          </label>
          <button type="submit" disabled={saving} className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:border-green-500 disabled:opacity-60">
            {saving ? "Saqlanmoqda…" : "Şu parolni örnatiş"}
          </button>
        </>
      )}
    </Dialog>
  );
}
