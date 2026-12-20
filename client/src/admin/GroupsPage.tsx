import { displayPhone } from "../lib/phone";
import { levelName, levelNames, LEVEL_NUMBERS } from "../qabul/levels";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { History, IdCard, Plus, RefreshCw, UserMinus, UsersRound } from "lucide-react";
import { panelPath } from "../services/subdomains";
import {
  createGroup,
  getGroup,
  getGroupsPage,
  getGroupTeachers,
  removeGroupMember,
  updateGroup,
  type Group,
  type GroupDetail,
  type DepartureReason,
  type GroupSlot,
  getGroupFilials,
} from "../services/api";
import { getRooms, getSettings, type Room } from "../services/academicApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { Dialog, inputClass, money, primaryButton } from "./ui";
import MoneyInput from '../components/MoneyInput';
import { DeparturesDialog, RemoveMemberDialog } from "./GroupDepartures";

const SUBJECTS = [
  "Ona tili va adabiyoti", "Fizika", "Rus tili va adabiyoti", "IELTS", "Tarix", "Biologiya",
  "Huquq", "Geografiya", "Matematika", "Kimyo", "Ingliz tili", "Turk tili",
];


export default function GroupsPage() {
  const [actionError, setActionError] = useState("");
  const [creating, setCreating] = useState(false);
  const [leaving, setLeaving] = useState<{ groupId: number; studentId: string; studentName: string; groupName: string } | null>(null);
  const [showDepartures, setShowDepartures] = useState(false);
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
      setActionError(cause instanceof Error ? cause.message : "Guruhni oçib bölmadi.");
    }
  }

  async function toggleActive(group: Group) {
    setActionError("");
    try {
      await updateGroup(group.id, { isActive: !group.isActive });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Guruhni yangilab bölmadi.");
    }
  }

  async function confirmRemove(input: { reason: DepartureReason; note: string }) {
    if (!leaving) return;
    setActionError("");
    setOpenGroup(await removeGroupMember(leaving.groupId, leaving.studentId, input));
    setLeaving(null);
    await load();
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><UsersRound size={24} /></span>
        <div>
          <h2>Guruhlar</h2>
          <p>Fan va daraja böyiça guruhlar. Öquvçilar “Qabul” bölimidan biriktiriladi.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilaş
          </button>
          <button type="button" onClick={() => setShowDepartures(true)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-green-500 hover:bg-green-50">
            <History size={16} /> Ketganlar
          </button>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi guruh
          </button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Guruh, fan yoki sinf" label="Guruhlarni qidiriş" />
        <FilterSelect label="Fan" value={subject} onChange={setSubject} options={SUBJECTS.map((value) => ({ value, label: value }))} />
        <FilterSelect label="Daraja" value={level} onChange={setLevel} options={LEVEL_NUMBERS.map((value) => ({ value: String(value), label: subject ? levelName(subject, value) : `${value}-daraja` }))} />
        <FilterSelect label="Holati" value={active} onChange={setActive} options={[{ value: "true", label: "Faol" }, { value: "false", label: "Yopilgan" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && groups.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : groups.length === 0 ? (
          <div className="p-10 text-center">
            <UsersRound className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{hasFilters ? "Heç narsa topilmadi" : "Guruhlar hozirça yöq"}</h3>
            <p className="mt-2 text-sm text-gray-500">{hasFilters ? "Filtr yoki qidiruvni özgartirib köring." : "Fan va daraja böyiça birinçi guruhni oçing."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="whitespace-nowrap px-3 py-3.5">Guruh</th><th className="whitespace-nowrap px-3 py-3.5">Filial</th><th className="whitespace-nowrap px-3 py-3.5">Sinf</th><th className="whitespace-nowrap px-3 py-3.5">Öqituvçi</th><th className="whitespace-nowrap px-3 py-3.5">Dars jadvali</th><th className="whitespace-nowrap px-3 py-3.5">Oylik narx</th><th className="whitespace-nowrap px-3 py-3.5">Öquvçilar</th><th className="whitespace-nowrap px-3 py-3.5">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {groups.map((group) => (
                  <tr key={group.id} className={group.isActive ? "" : "opacity-60"}>
                    <td className="min-w-[170px] px-3 py-3.5"><strong className="block text-gray-900">{group.name}</strong>
                      <small className="block whitespace-nowrap text-gray-500">{group.subject} · {levelName(group.subject, group.level)}</small>
                      {!group.isActive && <span className="mt-1 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">Yopilgan</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-gray-700">{group.filialName ?? "—"}</td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-gray-700">{group.roomName ?? "—"}</td>
                    <td className="px-3 py-3.5"><TeacherCell group={group} teachers={teachers} onSaved={() => void load()} onError={setActionError} /></td>
                    <td className="min-w-[170px] px-3 py-3.5"><ScheduleCell group={group} onSaved={() => void load()} onError={setActionError} /></td>
                    <td className="whitespace-nowrap px-3 py-3.5"><FeeCell group={group} onSaved={() => void load()} /></td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-gray-900">{group.memberCount} <span className="font-normal text-gray-500">/ {group.capacity}</span></td>
                                        <td className="px-3 py-3.5">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void open(group.id)} className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50">Öquvçilar</button>
                        <button type="button" onClick={() => void toggleActive(group)} className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50">
                          {group.isActive ? "Yopiş" : "Oçiş"}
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
        <Dialog
          title={openGroup.name}
          description={`${openGroup.subject} · ${levelName(openGroup.subject, openGroup.level)} · ${openGroup.memberCount} / ${openGroup.capacity} öquvçi`}
          onClose={() => setOpenGroup(null)}
          wide
        >
          {openGroup.members.length === 0 ? (
            <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">Guruhda hali öquvçi yöq.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {openGroup.members.map((member) => (
                <li key={member.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link to={panelPath(`/admin/students/${member.id}`)} className="block truncate text-sm font-bold text-gray-900 hover:text-green-700 hover:underline" title="Öquvçi kartasini oçiş">{member.fullName}</Link>
                    <small className="text-gray-500">{displayPhone(member.phone1)} · {member.grade}</small>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Link to={panelPath(`/admin/students/${member.id}`)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 px-3 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"><IdCard size={14} /> Karta</Link>
                    <button type="button" onClick={() => setLeaving({ groupId: openGroup.id, studentId: member.id, studentName: member.fullName, groupName: openGroup.name })} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 px-3 text-xs font-semibold text-red-600 transition hover:bg-red-50"><UserMinus size={14} /> Guruhdan çiqariş</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      )}

      {leaving && <RemoveMemberDialog studentName={leaving.studentName} groupName={leaving.groupName} onClose={() => setLeaving(null)} onConfirm={confirmRemove} />}
      {showDepartures && <DeparturesDialog onClose={() => setShowDepartures(false)} />}
    </div>
  );
}

function TeacherCell({ group, teachers, onSaved, onError }: { group: Group; teachers: Array<{ id: number; fullName: string }>; onSaved: () => void; onError: (message: string) => void }) {
  async function change(value: string) {
    try {
      await updateGroup(group.id, { teacherId: value ? Number(value) : null });
      onSaved();
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : "Öqituvçini özgartirib bölmadi.");
    }
  }
  return (
    <select aria-label={`${group.name} öqituvçisi`} value={group.teacherId ?? ""} onChange={(event) => void change(event.target.value)} className="h-9 max-w-[180px] rounded-lg border border-gray-200 bg-white px-2.5 text-xs outline-none focus:border-green-500">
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
  const [filials, setFilials] = useState<Array<{ id: number; name: string }>>([]);
  const [filialId, setFilialId] = useState("");
  const [schedule, setSchedule] = useState<GroupSlot[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getGroupFilials().then(setFilials).catch(() => undefined);
    getRooms().then((all) => setRooms(all.filter((r) => r.isActive))).catch(() => undefined);
    getSettings().then((s) => setCapacity(s.defaultGroupCapacity)).catch(() => undefined);
    getGroupTeachers().then(setTeachers).catch(() => undefined);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await createGroup({ name: name.trim(), subject, level, capacity, monthlyFee, roomId: roomId ? Number(roomId) : null, teacherId: teacherId ? Number(teacherId) : null, filialId: Number(filialId), schedule });
      onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Guruhni yaratib bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title="Yangi guruh" onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">Guruh nomi
        <input required minLength={2} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan, Matematika A1" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Filial
        <select required value={filialId} onChange={(e) => setFilialId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
          <option value="">Filialni tanlang</option>
          {filials.map((filial) => <option key={filial.id} value={filial.id}>{filial.name}</option>)}
        </select>
        <span className="mt-1 block text-xs font-normal text-gray-500">Guruh tölovlari va moliyaçi rejasi shu filialga hisoblanadi.</span>
      </label>
      <label className="block text-sm font-semibold text-gray-700">Fan
        <select value={subject} onChange={(e) => setSubject(e.target.value)} className={`mt-1.5 ${inputClass}`}>
          {SUBJECTS.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Daraja
          <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className={`mt-1.5 ${inputClass}`}>
            {LEVEL_NUMBERS.map((item) => <option key={item} value={item}>{levelNames(subject)[item - 1]}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold text-gray-700">Siğim
          <input type="number" min={1} max={200} required value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <label className="block text-sm font-semibold text-gray-700">Oylik tölov narxi (söm)
        <input type="number" min={0} step={1000} value={monthlyFee} onChange={(e) => setMonthlyFee(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
        <span className="mt-1 block text-xs font-normal text-gray-500">0 bölsa, bu guruh uçun qarz hisoblanmaydi.</span>
      </label>
      <label className="block text-sm font-semibold text-gray-700">Sinf (xona)
        <select value={roomId} onChange={(e) => setRoomId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
          <option value="">Biriktirilmagan</option>
          {rooms.map((room) => <option key={room.id} value={room.id}>{room.name} ({room.capacity} örin)</option>)}
        </select>
      </label>
      <label className="block text-sm font-semibold text-gray-700">Öqituvçi
        <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
          <option value="">Biriktirilmagan</option>
          {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
        </select>
        <span className="mt-1 block text-xs font-normal text-gray-500">Öquvçi guruhga qöşilganda öqituvçiga uning ma’lumotlari, test natijasi va zaif mavzulari bildirişnoma bölib boradi.</span>
      </label>
      <div className="text-sm font-semibold text-gray-700">Dars jadvali
        <div className="mt-1.5"><ScheduleEditor value={schedule} onChange={setSchedule} /></div>
        <span className="mt-1 block text-xs font-normal text-gray-500">Öqituvçi biriktirilsa, jadval uning jurnaliga ham köçadi.</span>
      </div>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>
        {saving ? "Saqlanmoqda…" : "Guruh yaratiş"}
      </button>
    </Dialog>
  );
}

const DAYS = ["Du", "Se", "Çor", "Pay", "Ju", "Şa", "Yak"];
const DEFAULT_SLOT = { start_time: "14:00", end_time: "15:30" };

/** Bir xil vaqtli kunlar birlashtiriladi: "Du, Chor, Ju · 15:00–16:30". */
const scheduleLines = (schedule: GroupSlot[]) => {
  const byTime = new Map<string, string[]>();
  for (const slot of schedule) {
    const key = `${slot.start_time}–${slot.end_time}`;
    byTime.set(key, [...(byTime.get(key) ?? []), DAYS[slot.day_of_week - 1]]);
  }
  return [...byTime].map(([time, days]) => `${days.join(", ")} · ${time}`);
};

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
      onError(cause instanceof Error ? cause.message : "Jadvalni saqlab bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" aria-label={`${group.name} jadvalini özgartiriş`} onClick={() => { setDraft(group.schedule); setEditing(true); }} className="rounded-lg px-2 py-1 text-left text-xs leading-5 text-gray-700 transition hover:bg-green-50">
        {group.schedule.length ? scheduleLines(group.schedule).map((line) => <span key={line} className="block whitespace-nowrap">{line}</span>) : <span className="text-gray-400">Belgilanmagan</span>}
      </button>
      {editing && (
        <Dialog title="Dars jadvali" description={group.name} onClose={() => setEditing(false)}>
          <ScheduleEditor value={draft} onChange={setDraft} />
          <button type="button" disabled={saving} onClick={() => void save()} className={`${primaryButton} w-full`}>
            {saving ? "Saqlanmoqda…" : "Saqlaş"}
          </button>
        </Dialog>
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
      setError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
    }
  }

  if (!editing) {
    return (
      <button type="button" aria-label={`${group.name} narxini özgartiriş`} onClick={() => { setValue(group.monthlyFee); setEditing(true); }} className="rounded-lg px-2 py-1 text-left text-gray-700 hover:bg-green-50">
        {group.monthlyFee > 0 ? money(group.monthlyFee) : <span className="text-gray-400">Belgilanmagan</span>}
      </button>
    );
  }
  return (
    <div>
      <MoneyInput
        autoFocus
        min={0}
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
