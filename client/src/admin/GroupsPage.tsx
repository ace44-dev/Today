import { displayPhone } from "../lib/phone";
import { asGroupCapacity, DEFAULT_GROUP_CAPACITY, GROUP_CAPACITIES } from "../lib/groupCapacity";
import { levelName, levelNames, LEVEL_NUMBERS } from "../qabul/levels";
import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Flag, History, IdCard, Plus, RefreshCw, UserMinus, UsersRound } from "lucide-react";
import { endGroup } from "../services/groupResultsApi";
import FilialTag from "../components/FilialTag";
import { panelPath } from "../services/subdomains";
import { getUserRole } from "../services/auth";
import {
  createGroup,
  distributeGroupOwners,
  getGroup,
  getGroupCanAssign,
  getGroupOwners,
  getGroupsPage,
  getGroupTeachers,
  removeGroupMember,
  cancelPendingGroup,
  updateGroup,
  type Group,
  type GroupDetail,
  type GroupOwner,
  type GroupSlot,
} from "../services/api";
import { getRooms, getSettings, type Room } from "../services/academicApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { Dialog, inputClass, primaryButton } from "./ui";
import { DeparturesDialog, RemoveMemberDialog } from "./GroupDepartures";
import TimeInput from '../components/TimeInput';
import { TEACHING_SUBJECTS } from './subjects';

const SUBJECTS: readonly string[] = TEACHING_SUBJECTS;


export default function GroupsPage() {
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [owners, setOwners] = useState<GroupOwner[]>([]);
  const role = getUserRole();
  const canEnd = role === "superadmin" || role === "manager" || role === "head_manager";
  const [canAssign, setCanAssign] = useState(role === "superadmin");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Group | null>(null);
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

  async function cancelPending(id: number, name: string) {
    if (!window.confirm(`«${name}» guruhi bekor qilinsinmi? Faqat böş guruhni bekor qiliş mumkin.`)) return;
    try { await cancelPendingGroup(id); load(); }
    catch (cause) { window.alert(cause instanceof Error ? cause.message : "Bekor qilib bölmadi."); }
  }
  const error = actionError || list.error;
  const hasFilters = Boolean(search || subject || level || active);

  useEffect(() => {
    getGroupTeachers().then(setTeachers).catch(() => undefined);
    if (role === "manager" || role === "head_manager") getGroupCanAssign().then((result) => setCanAssign(result.canAssign)).catch(() => undefined);
  }, [role]);

  useEffect(() => {
    if (canAssign) getGroupOwners().then(setOwners).catch(() => undefined);
  }, [canAssign]);

  async function distribute() {
    setActionError("");
    if (!window.confirm("Biriktirilmagan guruhlar filialdagi menejerlar va moliyachilar orasida teng taqsimlansinmi? Qo‘lda biriktirilganlarga tegilmaydi.")) return;
    try {
      const result = await distributeGroupOwners();
      setNotice(result.assigned > 0 ? `${result.assigned} ta biriktirish bajarildi.` : "Taqsimlanadigan guruh yoki bir nechta xodim topilmadi.");
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Taqsimlab bölmadi.");
    }
  }

  async function open(id: number) {
    setActionError("");
    try {
      setOpenGroup(await getGroup(id));
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Guruhni oçib bölmadi.");
    }
  }

  const [ending, setEnding] = useState<Group | null>(null);
  const [endNotice, setEndNotice] = useState("");
  async function confirmEnd() {
    if (!ending) return;
    setActionError("");
    try {
      const res = await endGroup(ending.id);
      setEndNotice(`«${ending.name}» tugatildi. O‘qituvçi ${res.students} ta o‘quvçining natijasini ${res.deadline} gacha kiritadi («Tugatilgan guruhlar» bölimi).`);
      setEnding(null);
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Guruhni tugatib bölmadi.");
      setEnding(null);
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

  async function confirmRemove(input: { reasons: string[]; note: string }) {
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
          <p>Fan va daraja böyiça guruhlar. Öquvçilar “Guruhga qöyiş” bölimidan biriktiriladi.</p>
        </div>
        <div className="ml-auto flex shrink-0 flex-wrap justify-end gap-2 [&>button]:whitespace-nowrap">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilaş
          </button>
          {canAssign && (
            <button type="button" onClick={() => void distribute()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-green-500 hover:bg-green-50">
              <UsersRound size={16} /> Teng taqsimlaş
            </button>
          )}
          <button type="button" onClick={() => setShowDepartures(true)} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:border-green-500 hover:bg-green-50">
            <History size={16} /> Ketganlar
          </button>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi guruh
          </button>
        </div>
      </div>

      <ErrorNote message={error} />
      {endNotice && <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-800">{endNotice}</p>}
      {notice && <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-2.5 text-sm text-green-800">{notice}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Guruh, fan yoki sinf" label="Guruhlarni qidiriş" />
        <FilterSelect label="Fan" value={subject} onChange={setSubject} options={SUBJECTS.map((value) => ({ value, label: value }))} />
        <FilterSelect label="Daraja" value={level} onChange={setLevel} options={LEVEL_NUMBERS.map((value) => ({ value: String(value), label: subject ? levelName(subject, value) : `${value}-daraja` }))} />
        <FilterSelect label="Holati" value={active} onChange={setActive} options={[{ value: "true", label: "Faol" }, { value: "pending", label: "Kutilayotgan" }, { value: "false", label: "Yopilgan" }]} />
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
            <table className="w-full min-w-[1000px] text-left text-sm [&_td]:!px-2.5 [&_th]:!px-2.5">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="whitespace-nowrap px-3 py-3.5">Guruh</th><th className="whitespace-nowrap px-3 py-3.5">Sinf</th><th className="whitespace-nowrap px-3 py-3.5">Öqituvçi</th><th className="whitespace-nowrap px-3 py-3.5">Menejer / Moliyaçi</th><th className="whitespace-nowrap px-3 py-3.5">Dars jadvali</th><th className="whitespace-nowrap px-3 py-3.5">Öquvçilar</th><th className="whitespace-nowrap px-3 py-3.5">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {groups.map((group) => (
                  <tr key={group.id} className={group.isActive ? "" : "opacity-60"}>
                    <td className="min-w-[170px] px-3 py-3.5"><strong className="block text-gray-900"><FilialTag id={group.filialId} />{group.name}</strong>
                      <small className="block whitespace-nowrap text-gray-500">{group.subject} · {levelName(group.subject, group.level)}</small>
                      {group.endedAt ? <span className="mt-1 inline-block rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">Tugatilgan · natija {group.resultDeadline} gacha</span>
                        : !group.isActive && !group.activatedAt ? <span className="mt-1 inline-flex items-center gap-2">
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">Kutilayotgan</span>
                            <button type="button" className="text-[11px] font-semibold text-red-600 hover:underline" onClick={(event) => { event.stopPropagation(); void cancelPending(group.id, group.name); }}>Bekor qiliş</button>
                          </span>
                        : !group.isActive && <span className="mt-1 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600">Yopilgan</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3.5 text-gray-700">{group.roomName ?? "—"}</td>
                    <td className="px-3 py-3.5"><TeacherCell group={group} /></td>
                    <td className="min-w-[160px] px-3 py-3.5"><OwnerCells group={group} /></td>
                    <td className="px-3 py-3.5"><ScheduleCell group={group} onSaved={() => void load()} onError={setActionError} /></td>
                    <td className="whitespace-nowrap px-3 py-3.5 font-semibold text-gray-900"><CapacityCell group={group} /></td>
                                        <td className="px-3 py-3.5">
                      <div className="grid w-[196px] grid-cols-2 gap-1.5 [&>button]:justify-center">
                        <button type="button" onClick={() => void open(group.id)} className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50">Öquvçilar</button>
                        {!group.endedAt && (
                          <button type="button" onClick={() => setEditing(group)} className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50">Tahrirlaş</button>
                        )}
                        {!group.endedAt && (
                          <button type="button" onClick={() => void toggleActive(group)} className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50">
                            {group.isActive ? "Yopiş" : "Oçiş"}
                          </button>
                        )}
                        {!group.endedAt && group.isActive && canEnd && (
                          <button type="button" onClick={() => setEnding(group)} className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 transition hover:border-blue-500 hover:bg-blue-50">
                            <Flag className="h-3.5 w-3.5" />Tugatiş
                          </button>
                        )}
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

      {editing && (
        <EditGroupDialog
          group={editing}
          teachers={teachers}
          owners={owners}
          canAssign={canAssign}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setNotice("Guruh saqlandi."); void load(); }}
        />
      )}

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
      {ending && (
        <Dialog title={`Guruhni tugatiş: ${ending.name}`} onClose={() => setEnding(null)}
          description="Guruh yopiladi va «Tugatilgan guruhlar»ga ötadi. O‘qituvçi fan qoidasidagi muddat içida har o‘quvçining sertifikat natijasini kiritadi; natija kiritilmagan yoki minimal darajadan past o‘quvçi uçun o‘qituvçiga jarima yoziladi. Bu amalni qaytarib bo‘lmaydi.">
          <p className="text-sm text-gray-700">Guruhda {ending.memberCount} ta o‘quvçi bor. O‘qituvçi: {ending.teacherName ?? "biriktirilmagan"}.</p>
          <button type="button" onClick={() => void confirmEnd()} className={`${primaryButton} w-full`}>Ha, guruhni tugataman</button>
        </Dialog>
      )}
    </div>
  );
}

function TeacherCell({ group }: { group: Group }) {
  return group.teacherName
    ? <span className="block min-w-[120px] text-xs font-semibold text-gray-800">{group.teacherName}</span>
    : <span className="text-xs text-gray-400">Biriktirilmagan</span>;
}

function OwnerCells({ group }: { group: Group }) {
  return (
    <div className="flex flex-col gap-1 text-xs text-gray-700">
      <span><span className="text-gray-500">Menejer:</span> {group.managerName ?? <span className="text-gray-400">biriktirilmagan</span>}</span>
      <span><span className="text-gray-500">Moliyaçi:</span> {group.accountantName ?? <span className="text-gray-400">biriktirilmagan</span>}</span>
    </div>
  );
}

/** Siğim: faqat 16/18/20/24. Excel'dan kelgan boshqa son (masalan 80) "tanlanmagan" deb ochiq ko'rsatiladi. */
function CapacityCell({ group }: { group: Group }) {
  const valid = (GROUP_CAPACITIES as readonly number[]).includes(group.capacity);
  if (valid) return <>{group.memberCount} <span className="font-normal text-gray-500">/ {group.capacity}</span></>;
  return (
    <>
      {group.memberCount} <span className="font-normal text-gray-500">öquvçi</span>
      <span className={`block text-[11px] font-semibold ${group.memberCount > 24 ? "text-amber-700" : "text-gray-500"}`}>
        {group.memberCount > 24 ? "24 dan köp: guruhni bölish kerak" : "Siğim tanlanmagan"}
      </span>
    </>
  );
}

/** Öqituvçi, menejer, moliyaçi va siğim bitta oynada: jadvalda bilmasdan özgartirib yuborilmaydi. */
function EditGroupDialog({ group, teachers, owners, canAssign, onClose, onSaved }: {
  group: Group;
  teachers: Array<{ id: number; fullName: string }>;
  owners: GroupOwner[];
  canAssign: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const validCapacity = (GROUP_CAPACITIES as readonly number[]).includes(group.capacity);
  const capacityOptions = GROUP_CAPACITIES.filter((n) => n >= group.memberCount);
  const [teacherId, setTeacherId] = useState(group.teacherId ? String(group.teacherId) : "");
  const [managerId, setManagerId] = useState(group.managerId ? String(group.managerId) : "");
  const [accountantId, setAccountantId] = useState(group.accountantId ? String(group.accountantId) : "");
  const [capacity, setCapacity] = useState(String(group.capacity));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const listOf = (kind: "manager" | "accountant") => owners.filter((owner) => owner.role === kind && owner.filialId === group.filialId);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateGroup(group.id, {
        teacherId: teacherId ? Number(teacherId) : null,
        ...(canAssign ? { managerId: managerId ? Number(managerId) : null, accountantId: accountantId ? Number(accountantId) : null } : {}),
        ...(Number(capacity) !== group.capacity ? { capacity: Number(capacity) } : {}),
      });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
    } finally {
      setSaving(false);
    }
  }

  const ownerSelect = (kind: "manager" | "accountant", label: string, value: string, set: (v: string) => void, currentName: string | null) => {
    const list = listOf(kind);
    return (
      <label className="block text-sm font-semibold text-gray-700">{label}
        <select value={value} onChange={(e) => set(e.target.value)} className={`mt-1.5 ${inputClass}`}>
          <option value="">Biriktirilmagan</option>
          {list.map((owner) => <option key={owner.id} value={owner.id}>{owner.fullName}</option>)}
          {value && !list.some((owner) => String(owner.id) === value) && <option value={value}>{currentName}</option>}
        </select>
      </label>
    );
  };

  return (
    <Dialog title="Guruhni tahrirlaş" description={group.name} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="space-y-4">
        <label className="block text-sm font-semibold text-gray-700">Öqituvçi
          <select value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            <option value="">Biriktirilmagan</option>
            {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.fullName}</option>)}
          </select>
        </label>
        {canAssign && ownerSelect("manager", "Menejer", managerId, setManagerId, group.managerName)}
        {canAssign && ownerSelect("accountant", "Moliyaçi", accountantId, setAccountantId, group.accountantName)}
        <label className="block text-sm font-semibold text-gray-700">Siğim
          <select value={capacity} onChange={(e) => setCapacity(e.target.value)} className={`mt-1.5 ${inputClass}`}>
            {!validCapacity && <option value={group.capacity}>Tanlanmagan</option>}
            {capacityOptions.map((n) => <option key={n} value={n}>{n} öquvçi</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">
            {capacityOptions.length ? `Hozir guruhda ${group.memberCount} öquvçi.` : `Guruhda ${group.memberCount} öquvçi: 24 dan köp, avval guruhni bölish kerak.`}
          </span>
        </label>
        {error && <ErrorNote message={error} />}
        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </form>
    </Dialog>
  );
}

function CreateGroupDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [level, setLevel] = useState(1);
  const [capacity, setCapacity] = useState(DEFAULT_GROUP_CAPACITY);
  const [pending, setPending] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [teachers, setTeachers] = useState<Array<{ id: number; fullName: string }>>([]);
  const [teacherId, setTeacherId] = useState("");
  const [schedule, setSchedule] = useState<GroupSlot[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getRooms().then((all) => setRooms(all.filter((r) => r.isActive))).catch(() => undefined);
    getSettings().then((s) => setCapacity(asGroupCapacity(s.defaultGroupCapacity))).catch(() => undefined);
    getGroupTeachers().then(setTeachers).catch(() => undefined);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await createGroup({ name: name.trim(), subject, level, capacity, roomId: roomId ? Number(roomId) : null, teacherId: teacherId ? Number(teacherId) : null, schedule, isActive: !pending });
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
          <select required value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`}>
            {GROUP_CAPACITIES.map((n) => <option key={n} value={n}>{n} öquvçi</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-gray-500">Guruh faqat 16, 18, 20 yoki 24 öquvçiga oçiladi.</span>
        </label>
      </div>
      <label className="flex cursor-pointer items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={pending} onChange={(e) => setPending(e.target.checked)} className="mt-0.5" />
        <span><b>Kutilayotgan guruh</b> — öquvçilar yig‘ilmoqda, hali oçilmagan. Sotuv bölimi ham köradi; kamida 7 öquvçi bilan «Oçiş» bosiladi.</span>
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
                <TimeInput ariaLabel={`${label} boshlanishi`} value={slot.start_time} onChange={(value) => setTime(day, { start_time: value })} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
                <span className="text-gray-400">–</span>
                <TimeInput ariaLabel={`${label} tugashi`} value={slot.end_time} onChange={(value) => setTime(day, { end_time: value })} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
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
