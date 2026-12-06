import { useEffect, useState, type FormEvent } from "react";
import { Plus, RefreshCw, UsersRound, X } from "lucide-react";
import {
  createGroup,
  getGroup,
  getGroupsPage,
  getGroupTeachers,
  removeGroupMember,
  updateGroup,
  type Group,
  type GroupDetail,
  type GroupSlot,
} from "../services/api";
import { getRooms, getSettings, type Room } from "../services/academicApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { money } from "./ui";

const SUBJECTS = [
  "Ona tili va adabiyoti", "Fizika", "Rus tili va adabiyoti", "IELTS", "Tarix", "Biologiya",
  "Huquq", "Geografiya", "Matematika", "Kimyo", "Ingliz tili", "Turk tili",
];

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

export default function GroupsPage() {
  const [actionError, setActionError] = useState("");
  const [creating, setCreating] = useState(false);
  const [teachers, setTeachers] = useState<Array<{ id: number; fullName: string }>>([]);
  const [openGroup, setOpenGroup] = useState<GroupDetail | null>(null);
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("");
  const [level, setLevel] = useState("");
  const [active, setActive] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<Group>(
    (page, pageSize) => getGroupsPage({ page, pageSize, q: search, subject, level, active }),
    [search, subject, level, active],
  );
  const { items: groups, loading, total, reload: load } = list;
  const error = actionError || list.error;
  const hasFilters = Boolean(search || subject || level || active);

  useEffect(() => {
    getGroupTeachers().then(setTeachers).catch(() => undefined);
  }, []);

  async function open(id: number) {
    setActionError("");
    try {
      setOpenGroup(await getGroup(id));
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Guruhni ochib bo‘lmadi.");
    }
  }

  async function toggleActive(group: Group) {
    setActionError("");
    try {
      await updateGroup(group.id, { isActive: !group.isActive });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Guruhni yangilab bo‘lmadi.");
    }
  }

  async function removeMember(groupId: number, studentId: string) {
    setActionError("");
    try {
      setOpenGroup(await removeGroupMember(groupId, studentId));
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "O‘quvchini guruhdan chiqarib bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><UsersRound size={24} /></span>
        <div>
          <h2>Guruhlar</h2>
          <p>Fan va daraja bo‘yicha guruhlar. O‘quvchilar “Qabul” bo‘limidan biriktiriladi.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilash
          </button>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi guruh
          </button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Guruh, fan yoki sinf" label="Guruhlarni qidirish" />
        <FilterSelect label="Fan" value={subject} onChange={setSubject} options={SUBJECTS.map((value) => ({ value, label: value }))} />
        <FilterSelect label="Daraja" value={level} onChange={setLevel} options={[1, 2, 3].map((value) => ({ value: String(value), label: `${value}-daraja` }))} />
        <FilterSelect label="Holati" value={active} onChange={setActive} options={[{ value: "true", label: "Faol" }, { value: "false", label: "Yopilgan" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && groups.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : groups.length === 0 ? (
          <div className="p-10 text-center">
            <UsersRound className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{hasFilters ? "Hech narsa topilmadi" : "Guruhlar hozircha yo‘q"}</h3>
            <p className="mt-2 text-sm text-gray-500">{hasFilters ? "Filtr yoki qidiruvni o‘zgartirib ko‘ring." : "Fan va daraja bo‘yicha birinchi guruhni oching."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Guruh</th><th className="px-5 py-4">Fan</th><th className="px-5 py-4">Daraja</th><th className="px-5 py-4">Sinf</th><th className="px-5 py-4">O‘qituvchi</th><th className="px-5 py-4">Dars jadvali</th><th className="px-5 py-4">Oylik narx</th><th className="px-5 py-4">O‘quvchilar</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {groups.map((group) => (
                  <tr key={group.id} className={group.isActive ? "" : "opacity-60"}>
                    <td className="px-5 py-4"><strong className="text-gray-900">{group.name}</strong></td>
                    <td className="px-5 py-4 text-gray-700">{group.subject}</td>
                    <td className="px-5 py-4 text-gray-700">{group.level}-daraja</td>
                    <td className="px-5 py-4 text-gray-700">{group.roomName ?? "—"}</td>
                    <td className="px-5 py-4"><TeacherCell group={group} teachers={teachers} onSaved={() => void load()} onError={setActionError} /></td>
                    <td className="px-5 py-4"><ScheduleCell group={group} onSaved={() => void load()} onError={setActionError} /></td>
                    <td className="px-5 py-4"><FeeCell group={group} onSaved={() => void load()} /></td>
                    <td className="px-5 py-4 text-gray-700">{group.memberCount} / {group.capacity}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${group.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                        {group.isActive ? "Faol" : "Yopilgan"}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void open(group.id)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50">O‘quvchilar</button>
                        <button type="button" onClick={() => void toggleActive(group)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                          {group.isActive ? "Yopish" : "Ochish"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {creating && (
        <CreateGroupDialog
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void load();
          }}
        />
      )}

      {openGroup && (
        <div role="dialog" aria-modal="true" aria-label={openGroup.name} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-gray-900">{openGroup.name}</h3>
                <p className="text-sm text-gray-500">{openGroup.subject} · {openGroup.level}-daraja · {openGroup.memberCount} / {openGroup.capacity}</p>
              </div>
              <button type="button" onClick={() => setOpenGroup(null)} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
            </div>
            {openGroup.members.length === 0 ? (
              <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">Guruhda hali o‘quvchi yo‘q.</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {openGroup.members.map((member) => (
                  <li key={member.id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <strong className="block text-sm text-gray-900">{member.fullName}</strong>
                      <small className="text-gray-500">{member.phone1} · {member.grade}</small>
                    </div>
                    <button type="button" onClick={() => void removeMember(openGroup.id, member.id)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50">Chiqarish</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TeacherCell({ group, teachers, onSaved, onError }: { group: Group; teachers: Array<{ id: number; fullName: string }>; onSaved: () => void; onError: (message: string) => void }) {
  async function change(value: string) {
    try {
      await updateGroup(group.id, { teacherId: value ? Number(value) : null });
      onSaved();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "O‘qituvchini o‘zgartirib bo‘lmadi.");
    }
  }
  return (
    <select aria-label={`${group.name} o‘qituvchisi`} value={group.teacherId ?? ""} onChange={(event) => void change(event.target.value)} className="max-w-[180px] rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-green-500">
      <option value="">Biriktirilmagan</option>
      {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
    </select>
  );
}

function CreateGroupDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [level, setLevel] = useState(1);
  const [capacity, setCapacity] = useState(15);
  const [roomId, setRoomId] = useState("");
  const [monthlyFee, setMonthlyFee] = useState(0);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [teachers, setTeachers] = useState<Array<{ id: number; fullName: string }>>([]);
  const [teacherId, setTeacherId] = useState("");
  const [schedule, setSchedule] = useState<GroupSlot[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getRooms().then((all) => setRooms(all.filter((r) => r.isActive))).catch(() => undefined);
    getSettings().then((s) => setCapacity(s.defaultGroupCapacity)).catch(() => undefined);
    getGroupTeachers().then(setTeachers).catch(() => undefined);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await createGroup({ name: name.trim(), subject, level, capacity, monthlyFee, roomId: roomId ? Number(roomId) : null, teacherId: teacherId ? Number(teacherId) : null, schedule });
      onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Guruhni yaratib bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Yangi guruh" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Yangi guruh</h3>
          <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
        </div>
        <ErrorNote message={error} />
        <label className="block text-sm font-semibold text-gray-700">Guruh nomi
          <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan, Matematika A1" className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Fan
          <select value={subject} onChange={(e) => setSubject(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            {SUBJECTS.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-700">Daraja
            <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className={`mt-1.5 ${inputClass}`}>
              {[1, 2, 3, 4].map((item) => <option key={item} value={item}>{item}-daraja</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold text-gray-700">Sig‘im
            <input type="number" min={1} max={200} required value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-gray-700">Oylik to‘lov narxi (so‘m)
          <input type="number" min={0} step={1000} value={monthlyFee} onChange={(e) => setMonthlyFee(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
          <span className="mt-1 block text-xs font-normal text-gray-500">0 bo‘lsa, bu guruh uchun qarz hisoblanmaydi.</span>
        </label>
        <label className="block text-sm font-semibold text-gray-700">Sinf (xona)
          <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            <option value="">Biriktirilmagan</option>
            {rooms.map((room) => <option key={room.id} value={room.id}>{room.name} ({room.capacity} o‘rin)</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-gray-700">O‘qituvchi
          <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            <option value="">Biriktirilmagan</option>
            {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">O‘quvchi guruhga qo‘shilganda o‘qituvchiga uning ma’lumotlari, test natijasi va zaif mavzulari bildirishnoma bo‘lib boradi.</span>
        </label>
        <div className="text-sm font-semibold text-gray-700">Dars jadvali
          <div className="mt-1.5"><ScheduleEditor value={schedule} onChange={setSchedule} /></div>
          <span className="mt-1 block text-xs font-normal text-gray-500">O‘qituvchi biriktirilsa, jadval uning jurnaliga ham ko‘chadi.</span>
        </div>
        <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
          {saving ? "Saqlanmoqda…" : "Guruh yaratish"}
        </button>
      </form>
    </div>
  );
}

const DAYS = ["Du", "Se", "Chor", "Pay", "Ju", "Sha", "Yak"];
const DEFAULT_SLOT = { start_time: "14:00", end_time: "15:30" };

const scheduleSummary = (schedule: GroupSlot[]) =>
  schedule.length ? schedule.map((slot) => `${DAYS[slot.day_of_week - 1]} ${slot.start_time}–${slot.end_time}`).join(", ") : "";

/** Haftaning kunlarini belgilab, har biriga vaqt qo'yiladi. */
function ScheduleEditor({ value, onChange }: { value: GroupSlot[]; onChange: (next: GroupSlot[]) => void }) {
  const slotOf = (day: number) => value.find((slot) => slot.day_of_week === day);
  const toggle = (day: number) =>
    onChange(slotOf(day) ? value.filter((slot) => slot.day_of_week !== day) : [...value, { day_of_week: day, ...DEFAULT_SLOT }].sort((a, b) => a.day_of_week - b.day_of_week));
  const setTime = (day: number, patch: Partial<GroupSlot>) => onChange(value.map((slot) => (slot.day_of_week === day ? { ...slot, ...patch } : slot)));
  return (
    <div className="space-y-2">
      {DAYS.map((label, index) => {
        const day = index + 1;
        const slot = slotOf(day);
        return (
          <div key={day} className="flex items-center gap-3">
            <label className="flex w-20 items-center gap-2 text-sm font-medium text-gray-700">
              <input type="checkbox" checked={Boolean(slot)} onChange={() => toggle(day)} /> {label}
            </label>
            {slot && (
              <>
                <input type="time" aria-label={`${label} boshlanishi`} value={slot.start_time} onChange={(e) => setTime(day, { start_time: e.target.value })} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm" />
                <span className="text-gray-400">–</span>
                <input type="time" aria-label={`${label} tugashi`} value={slot.end_time} onChange={(e) => setTime(day, { end_time: e.target.value })} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-sm" />
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Jadval qisqacha ko'rinadi; bosilsa, oynada tahrirlanadi va saqlanadi. */
function ScheduleCell({ group, onSaved, onError }: { group: Group; onSaved: () => void; onError: (message: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<GroupSlot[]>(group.schedule);
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await updateGroup(group.id, { schedule: draft });
      setEditing(false);
      onError("");
      onSaved();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Jadvalni saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" aria-label={`${group.name} jadvalini o‘zgartirish`} onClick={() => { setDraft(group.schedule); setEditing(true); }} className="max-w-[200px] rounded-lg px-2 py-1 text-left text-xs text-gray-700 hover:bg-green-50">
        {scheduleSummary(group.schedule) || <span className="text-gray-400">Belgilanmagan</span>}
      </button>
      {editing && (
        <div role="dialog" aria-modal="true" aria-label="Dars jadvali" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">{group.name}: dars jadvali</h3>
              <button type="button" onClick={() => setEditing(false)} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
            </div>
            <ScheduleEditor value={draft} onChange={setDraft} />
            <button type="button" disabled={saving} onClick={() => void save()} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
              {saving ? "Saqlanmoqda…" : "Saqlash"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Guruhning oylik narxi: bosilsa, joyida tahrirlanadi (Enter — saqlash, Esc — bekor). */
function FeeCell({ group, onSaved }: { group: Group; onSaved: () => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(group.monthlyFee);
  const [error, setError] = useState("");

  async function save() {
    if (value === group.monthlyFee) return setEditing(false);
    try {
      await updateGroup(group.id, { monthlyFee: value });
      setEditing(false);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
    }
  }

  if (!editing) {
    return (
      <button type="button" aria-label={`${group.name} narxini o‘zgartirish`} onClick={() => { setValue(group.monthlyFee); setEditing(true); }} className="rounded-lg px-2 py-1 text-left text-gray-700 hover:bg-green-50">
        {group.monthlyFee > 0 ? money(group.monthlyFee) : <span className="text-gray-400">Belgilanmagan</span>}
      </button>
    );
  }
  return (
    <div>
      <input
        autoFocus
        type="number"
        min={0}
        step={1000}
        aria-label="Oylik narx"
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
        onBlur={() => void save()}
        onKeyDown={(e) => { if (e.key === "Enter") void save(); if (e.key === "Escape") setEditing(false); }}
        className="w-32 rounded-lg border border-green-400 px-2 py-1 text-sm"
      />
      {error && <small className="block text-red-600">{error}</small>}
    </div>
  );
}
