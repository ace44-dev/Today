import { useState, type FormEvent } from "react";
import { Plus, RefreshCw, ShieldCheck } from "lucide-react";
import {
  createStaffUser,
  resetStaffPassword,
  getStaffUsersPage,
  updateStaffUser,
  type StaffUser,
} from "../services/api";
import { getAdminUser } from "../services/auth";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import FileUpload from "./FileUpload";
import { assetUrl } from "../services/siteApi";
import { Dialog } from "./ui";
import { ROLE_OPTIONS, roleLabel } from "./staffRoles";
import { ErrorNote, formatDate } from "./studentUi";


/** Rolga xos qisqa tavsif: filial, fan, planshet raqami, lavozim. */
const profileLine = (user: StaffUser) =>
  [user.position, user.branchName && `Filial: ${user.branchName}`, user.subject && `Fan: ${user.subject}`].filter(Boolean).join(" · ");

const dateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

export default function UsersPage() {
  const me = getAdminUser();
  const [actionError, setActionError] = useState("");
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<StaffUser | null>(null);
  const [editing, setEditing] = useState<StaffUser | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<StaffUser>(
    (page, pageSize) => getStaffUsersPage({ page, pageSize, q: search, role: roleFilter, active: activeFilter }),
    [search, roleFilter, activeFilter],
  );
  const { items: users, loading, total, reload: load } = list;
  const error = actionError || list.error;
  const hasFilters = Boolean(search || roleFilter || activeFilter);

  async function changeRole(user: StaffUser, role: StaffUser["role"]) {
    setActionError("");
    try {
      await updateStaffUser(user.id, { role });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Rolni o‘zgartirib bo‘lmadi.");
    }
  }

  async function unlock(user: StaffUser) {
    setActionError("");
    try {
      await updateStaffUser(user.id, { unlock: true });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Qulfni olib bo‘lmadi.");
    }
  }

  async function toggleActive(user: StaffUser) {
    setActionError("");
    try {
      await updateStaffUser(user.id, { isActive: !user.isActive });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Holatni o‘zgartirib bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><ShieldCheck size={24} /></span>
        <div>
          <h2>Xodimlar</h2>
          <p>Xodimlar, ularning rollari va kirish huquqlari.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilash
          </button>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi xodim
          </button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Ism, email yoki telefon" label="Xodimlarni qidirish" />
        <FilterSelect label="Rol" value={roleFilter} onChange={setRoleFilter} options={ROLE_OPTIONS} />
        <FilterSelect label="Holati" value={activeFilter} onChange={setActiveFilter} options={[{ value: "true", label: "Faol" }, { value: "false", label: "O‘chirilgan" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && users.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : users.length === 0 ? (
          <p className="p-10 text-center text-sm text-gray-500">{hasFilters ? "Hech narsa topilmadi. Filtr yoki qidiruvni o‘zgartirib ko‘ring." : "Xodimlar hozircha yo‘q."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Xodim</th><th className="px-5 py-4">Rol</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Oxirgi kirish</th><th className="px-5 py-4">Qo‘shilgan</th><th className="px-5 py-4">Amal</th></tr>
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
                        <span className="mt-1 block text-xs text-gray-600">{user.phone || "Telefon kiritilmagan"}</span>
                        {profileLine(user) && <span className="mt-1 block text-xs text-gray-600">{profileLine(user)}</span>}
                        <button type="button" onClick={() => setEditing(user)} className="mt-1 text-xs font-semibold text-green-700 hover:text-green-800">Tahrirlash</button>
                        </div>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <select aria-label={`${user.fullName} roli`} disabled={isMe} value={user.role} onChange={(e) => void changeRole(user, e.target.value as StaffUser["role"])} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-green-500 disabled:opacity-60">
                          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                        </select>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${user.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>{user.isActive ? "Faol" : "O‘chirilgan"}</span>
                        {user.lockedUntil && (
                          <button type="button" onClick={() => void unlock(user)} className="mt-2 block rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100" title={`${dateTime(user.lockedUntil)} gacha bloklangan`}>Bloklangan · qulfdan chiqarish</button>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-600">{dateTime(user.lastLoginAt)}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-xs text-gray-600">{formatDate(user.createdAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => setResetting(user)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">Parol</button>
                          {!isMe && (
                            <button type="button" onClick={() => void toggleActive(user)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                              {user.isActive ? "O‘chirish" : "Yoqish"}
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

      {creating && <CreateUserDialog onClose={() => setCreating(false)} onCreated={() => { setCreating(false); void load(); }} />}
      {resetting && <PasswordDialog user={resetting} onClose={() => setResetting(null)} />}
      {editing && <EditUserDialog user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
    </div>
  );
}

type Profile = { position: string; branchName: string; subject: string; avatarUrl: string };
const emptyProfile = (user?: StaffUser): Profile => ({
  position: user?.position ?? "",
  branchName: user?.branchName ?? "",
  subject: user?.subject ?? "",
  avatarUrl: user?.avatarUrl ?? "",
});

/** Faqat tanlangan rolga tegishli maydonlar ko'rsatiladi. */
function ProfileFields({ role, value, onChange }: { role: StaffUser["role"]; value: Profile; onChange: (next: Profile) => void }) {
  const set = (patch: Partial<Profile>) => onChange({ ...value, ...patch });
  return (
    <>
      <FileUpload kind="image" label="Profil rasmi (ixtiyoriy)" value={value.avatarUrl} onChange={(url) => set({ avatarUrl: url })} aspect="aspect-square" />
      <label className="block text-sm font-semibold text-gray-700">Lavozim <span className="font-normal text-gray-500">(ixtiyoriy)</span>
        <input maxLength={120} value={value.position} onChange={(e) => set({ position: e.target.value })} className={`mt-1.5 ${inputClass}`} />
      </label>
      {role === "branch" && (
        <label className="block text-sm font-semibold text-gray-700">Filial nomi
          <input required maxLength={120} value={value.branchName} onChange={(e) => set({ branchName: e.target.value })} placeholder="Masalan, Chilonzor filiali" className={`mt-1.5 ${inputClass}`} />
          <span className="mt-1 block text-xs font-normal text-gray-500">Kitob buyurtmalarida shu filial nomi avtomatik yoziladi.</span>
        </label>
      )}
      {role === "teacher" && (
        <label className="block text-sm font-semibold text-gray-700">Fan
          <input maxLength={100} value={value.subject} onChange={(e) => set({ subject: e.target.value })} className={`mt-1.5 ${inputClass}`} />
        </label>
      )}
    </>
  );
}

const profilePayload = (role: StaffUser["role"], value: Profile) => ({
  position: value.position.trim(),
  avatarUrl: value.avatarUrl,
  ...(role === "branch" ? { branchName: value.branchName.trim() } : {}),
  ...(role === "teacher" ? { subject: value.subject.trim() } : {}),
});

/** Yangi parol faqat bir marta ko'rsatiladi: nusxa olib xodimga bering. */
function CredentialsView({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Login: ${email}\nParol: ${password}`;
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Parol faqat hozir ko‘rsatiladi. Nusxa olib xodimga bering; keyin ko‘rib bo‘lmaydi, faqat yangisini yaratish mumkin.</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
        <dt className="text-gray-500">Login</dt><dd className="break-all font-semibold text-gray-900">{email}</dd>
        <dt className="text-gray-500">Parol</dt><dd className="select-all font-mono text-base font-bold tracking-wide text-gray-900">{password}</dd>
      </dl>
      <div className="flex gap-2">
        <button type="button" onClick={() => void copy()} className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:border-green-500">{copied ? "Nusxa olindi" : "Nusxa olish"}</button>
        <button type="button" onClick={onClose} className="flex-1 rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700">Tayyor</button>
      </div>
    </div>
  );
}

function CreateUserDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [created, setCreated] = useState<{ email: string; password: string } | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<StaffUser["role"]>("manager");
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
      setError(cause instanceof Error ? cause.message : "Xodimni yaratib bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    created ? <Dialog title="Xodim yaratildi" onClose={onCreated}><CredentialsView email={created.email} password={created.password} onClose={onCreated} /></Dialog> :
    <Dialog title="Yangi xodim" onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">F.I.Sh
        <input required minLength={3} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Email (login)
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Telefon {role === "teacher" && <span className="font-normal text-gray-500">(Telegram kirishi uchun)</span>}
        <input type="tel" required={role === "teacher"} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Rol
        <select value={role} onChange={(e) => setRole(e.target.value as StaffUser["role"])} className={`mt-1.5 ${inputClass}`}>
          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </label>
      <ProfileFields role={role} value={profile} onChange={setProfile} />
      <label className="block text-sm font-semibold text-gray-700">Parol <span className="font-normal text-gray-500">(bo‘sh qoldirsangiz, tizim o‘zi yaratadi)</span>
        <input type="password" minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="Avtomatik" className={`mt-1.5 ${inputClass}`} />
      </label>
      <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
        {saving ? "Saqlanmoqda…" : "Xodim qo‘shish"}
      </button>
    </Dialog>
  );
}

function EditUserDialog({ user, onClose, onSaved }: { user: StaffUser; onClose: () => void; onSaved: () => void }) {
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
      await updateStaffUser(user.id, { fullName: fullName.trim(), phone: phone.trim(), ...profilePayload(user.role, profile) });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={`Tahrirlash — ${user.email}`} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">F.I.Sh
        <input required minLength={3} maxLength={150} value={fullName} onChange={(e) => setFullName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Telefon raqami
        <input type="tel" required={user.role === "teacher"} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" className={`mt-1.5 ${inputClass}`} />
      </label>
      {user.role === "teacher" && <p className="text-xs leading-5 text-gray-500">O‘qituvchi Telegram botga shu raqamni yuborib profilini tasdiqlaydi.</p>}
      <ProfileFields role={user.role} value={profile} onChange={setProfile} />
      <p className="text-xs text-gray-500">Parol oxirgi marta almashtirilgan: {dateTime(user.passwordChangedAt)}</p>
      <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
        {saving ? "Saqlanmoqda…" : "Saqlash"}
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
      setError(cause instanceof Error ? cause.message : "Parolni almashtirib bo‘lmadi.");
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
      setError(cause instanceof Error ? cause.message : "Parol yaratib bo‘lmadi.");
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
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">Parol almashtirildi ({roleLabel(user.role)}).</p>
      ) : (
        <>
          <button type="button" disabled={saving} onClick={() => void generate()} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
            {saving ? "Yaratilmoqda…" : "Tizim yangi parol yaratsin"}
          </button>
          <p className="text-center text-xs text-gray-500">yoki o‘zingiz yozing</p>
          <label className="block text-sm font-semibold text-gray-700">Yangi parol (kamida 8 belgi)
            <input type="password" required minLength={8} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" className={`mt-1.5 ${inputClass}`} />
          </label>
          <button type="submit" disabled={saving} className="w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm font-semibold text-gray-700 hover:border-green-500 disabled:opacity-60">
            {saving ? "Saqlanmoqda…" : "Shu parolni o‘rnatish"}
          </button>
        </>
      )}
    </Dialog>
  );
}
