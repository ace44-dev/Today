import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Cake, Clock, LocateFixed, MapPin, Pencil, Plus, Settings2, Users } from "lucide-react";
import {
  assignPositionShift, assignShift, createShift, getHrStructure, listEmployees, listFilialGeo, listShifts, saveFilialGeo, updateShift,
  type EmployeeListItem, type FilialGeo, type Shift, type ShiftInput,
} from "../services/hrApi";
import HrPaySettings from "./HrPaySettings";
import HrBirthdaySettings from "./HrBirthdaySettings";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";
import TimeInput from '../components/TimeInput';
import { getUserRole } from "../services/auth";
import { hasText } from "../lib/alphabetFold";

const TABS = [
  { id: "pay", label: "Maoş va sinov", icon: Banknote },
  { id: "shifts", label: "Smenalar", icon: Clock },
  { id: "assign", label: "Kim qaysi smenada", icon: Users },
  { id: "geo", label: "Filial joylaşuvi", icon: MapPin },
  { id: "birthday", label: "Tug‘ilgan kun", icon: Cake },
] as const;
type TabId = (typeof TABS)[number]["id"];
/** Maoş va sinov sozlamalari faqat superadmin uchun: HR oylik bilan shug'ullanmaydi. */
const canSeePay = () => getUserRole() === "superadmin";

const nowrapButton = `${secondaryButton} whitespace-nowrap`;

const DAYS = ["Du", "Se", "Çö", "Pa", "Ju", "Şa", "Ya"];
const emptyShift: ShiftInput = { name: "", startTime: "09:00", endTime: "18:00", graceMin: 10, workDays: [1, 2, 3, 4, 5, 6], isActive: true, breakStart: null, breakEnd: null, dayTimes: {} };

/** HR sozlamalari: smenalar, filial joylaşuvi (davomat radiusi) va xodimlarga smena biriktirish. */
export default function HrSettingsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [filials, setFilials] = useState<FilialGeo[]>([]);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ id: number | null; value: ShiftInput } | null>(null);
  const [tab, setTab] = useState<TabId>(canSeePay() ? "pay" : "shifts");

  const load = useCallback(async () => {
    try {
      const [s, f, e] = await Promise.all([listShifts(), listFilialGeo(), listEmployees({})]);
      setShifts(s);
      setFilials(f);
      setEmployees(e.items.filter((item) => item.status !== "dismissed"));
    } catch (err) { setError((err as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const activeShifts = shifts.filter((shift) => shift.isActive);
  return (
    <div>
      <PageHeader icon={<Settings2 size={20} />} title="Sozlamalar" description="Davomat qoidalari: ish vaqti, filial joylaşuvi va kim qaysi smenada ekani." />
      <ErrorNote message={error} />

      <div className="mb-5 inline-flex flex-wrap gap-1 rounded-2xl border border-gray-200 bg-white p-1" role="tablist">
        {TABS.filter((t) => t.id !== "pay" || canSeePay()).map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            <Icon size={15} />{label}
          </button>
        ))}
      </div>

      {tab === "pay" && canSeePay() && <HrPaySettings />}
      {tab === "shifts" && (
        <ShiftsSection shifts={shifts} onAdd={() => setDialog({ id: null, value: emptyShift })} onEdit={(shift) => setDialog({ id: shift.id, value: { name: shift.name, startTime: shift.startTime, endTime: shift.endTime, graceMin: shift.graceMin, workDays: shift.workDays, isActive: shift.isActive, breakStart: shift.breakStart, breakEnd: shift.breakEnd, dayTimes: shift.dayTimes ?? {} } })} />
      )}
      {tab === "birthday" && <HrBirthdaySettings />}
      {tab === "geo" && <GeoSection filials={filials} onSaved={load} onError={setError} />}
      {tab === "assign" && <AssignSection employees={employees} shifts={activeShifts} onChanged={load} onError={setError} />}

      {dialog && <ShiftDialog id={dialog.id} initial={dialog.value} onClose={() => setDialog(null)} onSaved={async () => { setDialog(null); await load(); }} />}
    </div>
  );
}

const Section = ({ icon, title, text, action, children }: { icon: React.ReactNode; title: string; text: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <section className="mb-8">
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">{icon}{title}</h2>
        <p className="mt-0.5 max-w-2xl text-sm text-gray-500">{text}</p>
      </div>
      {action}
    </div>
    {children}
  </section>
);

/** Kunlik vaqtlarni bir xil vaqtli kunlar bo'yicha guruhlaydi: «Se, Pa, Sha: 14:00–16:00». */
function dayTimeGroups(shift: Shift): Array<{ days: string; time: string }> {
  const groups = new Map<string, number[]>();
  for (const day of shift.workDays) {
    const t = shift.dayTimes?.[String(day)];
    if (!t) continue;
    const key = `${t.start}–${t.end}`;
    groups.set(key, [...(groups.get(key) ?? []), day]);
  }
  return [...groups].map(([time, days]) => ({ time, days: days.map((d) => DAYS[d - 1]).join(", ") }));
}

function ShiftsSection({ shifts, onAdd, onEdit }: { shifts: Shift[]; onAdd: () => void; onEdit: (shift: Shift) => void }) {
  return (
    <Section icon={<Clock size={18} />} title="Smenalar" text="Ish vaqti va imtiyoz daqiqasi: şu vaqtgacha kelgan xodim kech qolgan hisoblanmaydi." action={<button type="button" className={primaryButton} onClick={onAdd}><Plus size={16} /> Smena qöşiş</button>}>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        {shifts.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">Hali smena yöq. Birinçi smenani qöşing, keyin xodimlarga biriktiring.</p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr><th className="px-3 py-3">Nomi</th><th className="px-3 py-3">Vaqt</th><th className="px-3 py-3">Tanaffus</th><th className="px-3 py-3">Imtiyoz</th><th className="px-3 py-3">Ish künlari</th><th className="px-3 py-3">Xodimlar</th><th className="px-3 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shifts.map((shift) => (
                <tr key={shift.id} className={shift.isActive ? "" : "opacity-50"}>
                  <td className="px-3 py-3 font-semibold text-gray-900">{shift.name}{!shift.isActive && <Badge className="ml-2 bg-gray-100 text-gray-500">Öçiq</Badge>}</td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                    {shift.startTime}–{shift.endTime}
                    {dayTimeGroups(shift).map((g) => <span key={g.days} className="block text-xs text-gray-500">{g.days}: {g.time}</span>)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums text-gray-600">{shift.breakStart && shift.breakEnd ? `${shift.breakStart}–${shift.breakEnd}` : "—"}</td>
                  <td className="px-3 py-3 text-gray-600">{shift.graceMin} daq</td>
                  <td className="px-3 py-3 text-gray-600">{DAYS.filter((_, i) => shift.workDays.includes(i + 1)).join(", ")}</td>
                  <td className="px-3 py-3 text-gray-600">{shift.employeeCount}</td>
                  <td className="px-3 py-3 text-right"><button type="button" className={nowrapButton} onClick={() => onEdit(shift)}><Pencil size={14} /> Tahrirlaş</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Section>
  );
}

function ShiftDialog({ id, initial, onClose, onSaved }: { id: number | null; initial: ShiftInput; onClose: () => void; onSaved: () => Promise<void> }) {
  const [form, setForm] = useState<ShiftInput>(initial);
  const [perDay, setPerDay] = useState(Object.keys(initial.dayTimes ?? {}).length > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toggle = (day: number) => setForm((f) => ({ ...f, workDays: f.workDays.includes(day) ? f.workDays.filter((d) => d !== day) : [...f.workDays, day].sort() }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const dayTimes = Object.fromEntries(Object.entries(form.dayTimes ?? {}).filter(([day, t]) => form.workDays.includes(Number(day)) && (t.start || t.end)));
      const body = { ...form, name: form.name.trim(), graceMin: Number(form.graceMin), dayTimes };
      if (id === null) await createShift(body); else await updateShift(id, body);
      await onSaved();
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Dialog title={id === null ? "Yangi smena" : "Smenani tahrirlaş"} onClose={onClose} onSubmit={(e) => void submit(e)}>
      <label className="block text-sm font-medium text-gray-700">Nomi
        <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} className={`${inputClass} mt-1`} placeholder="Masalan: Kunduzgi" />
      </label>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <label className="block text-sm font-medium text-gray-700">Boşlanişi
          <TimeInput required value={form.startTime} onChange={(value) => setForm({ ...form, startTime: value })} className={`${inputClass} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">Tugaşi
          <TimeInput required value={form.endTime} onChange={(value) => setForm({ ...form, endTime: value })} className={`${inputClass} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">Imtiyoz, daq
          <input required type="number" min={0} max={120} value={form.graceMin} onChange={(e) => setForm({ ...form, graceMin: Number(e.target.value) })} className={`${inputClass} mt-1`} />
        </label>
      </div>
      <div className="mt-3 rounded-xl border border-gray-200 p-3">
        <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <input type="checkbox" checked={!!form.breakStart} onChange={(e) => setForm({ ...form, breakStart: e.target.checked ? "13:00" : null, breakEnd: e.target.checked ? "14:00" : null })} />
          Tanaffus (ovqatlaniş vaqti)
        </label>
        <p className="mt-1 text-xs text-gray-500">Xodim şu vaqtda çiqib ovqatlanib kelişi mumkin. Tanaffus işlangan vaqtdan chiqariladi, kechikiş hisobiga ta’sir qilmaydi.</p>
        {form.breakStart && (
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium text-gray-700">Boşlanişi
              <TimeInput required value={form.breakStart} onChange={(value) => setForm({ ...form, breakStart: value })} className={`${inputClass} mt-1`} />
            </label>
            <label className="block text-sm font-medium text-gray-700">Tugaşi
              <TimeInput required value={form.breakEnd ?? ""} onChange={(value) => setForm({ ...form, breakEnd: value })} className={`${inputClass} mt-1`} />
            </label>
          </div>
        )}
      </div>
      <fieldset className="mt-3">
        <legend className="text-sm font-medium text-gray-700">Ish künlari</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {DAYS.map((day, i) => {
            const on = form.workDays.includes(i + 1);
            return <button key={day} type="button" aria-pressed={on} onClick={() => toggle(i + 1)} className={`h-9 w-11 rounded-lg border text-sm font-semibold transition ${on ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-600 hover:border-green-500"}`}>{day}</button>;
          })}
        </div>
      </fieldset>
      <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={perDay} onChange={(e) => { setPerDay(e.target.checked); if (!e.target.checked) setForm((f) => ({ ...f, dayTimes: {} })); }} />
        Kunlarga qarab boşqa vaqt (masalan, toq va juft kunlari)
      </label>
      {perDay && (
        <div className="mt-2 rounded-lg border border-gray-200 p-3">
          <p className="mb-2 text-xs text-gray-500">Bös qoldirilgan kun yuqoridagi umumiy vaqtni oladi.</p>
          {form.workDays.map((day) => {
            const t = form.dayTimes?.[String(day)] ?? { start: "", end: "" };
            const set = (patch: Partial<{ start: string; end: string }>) => setForm((f) => ({ ...f, dayTimes: { ...(f.dayTimes ?? {}), [String(day)]: { ...t, ...patch } } }));
            return (
              <div key={day} className="mb-1.5 grid grid-cols-[3rem_1fr_1fr_2rem] items-center gap-2">
                <span className="text-sm font-semibold text-gray-700">{DAYS[day - 1]}</span>
                <TimeInput value={t.start} onChange={(value) => set({ start: value })} className={inputClass} ariaLabel={`${DAYS[day - 1]} boşlaniş`} />
                <TimeInput value={t.end} onChange={(value) => set({ end: value })} className={inputClass} ariaLabel={`${DAYS[day - 1]} tugaş`} />
                {(t.start || t.end) ? (
                  <button type="button" aria-label={`${DAYS[day - 1]} vaqtini tozalaş`} title="Umumiy vaqtga qaytariş" className="h-9 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                    onClick={() => setForm((f) => { const next = { ...(f.dayTimes ?? {}) }; delete next[String(day)]; return { ...f, dayTimes: next }; })}>×</button>
                ) : <span />}
              </div>
            );
          })}
        </div>
      )}
      {id !== null && (
        <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.isActive ?? true} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Smena faol
        </label>
      )}
      <ErrorNote message={error} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={nowrapButton} onClick={onClose}>Bekor qilış</button>
        <button type="submit" className={primaryButton} disabled={busy || form.workDays.length === 0}>{busy ? "Saqlanmoqda…" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}

type GeoDraft = { lat: string; lng: string; radiusM: string };

function GeoSection({ filials, onSaved, onError }: { filials: FilialGeo[]; onSaved: () => Promise<void>; onError: (message: string) => void }) {
  const [drafts, setDrafts] = useState<Record<number, GeoDraft>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const draftOf = (f: FilialGeo): GeoDraft => drafts[f.id] ?? { lat: f.lat === null ? "" : String(f.lat), lng: f.lng === null ? "" : String(f.lng), radiusM: String(f.radiusM) };
  const patch = (f: FilialGeo, value: Partial<GeoDraft>) => setDrafts((d) => ({ ...d, [f.id]: { ...draftOf(f), ...value } }));

  const here = (f: FilialGeo) => {
    if (!navigator.geolocation) { onError("Brauzer joylaşuvni qö‘llamaydi."); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => patch(f, { lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) }),
      () => onError("Joylaşuvga ruxsat berilmadi. Koordinatani qölda kiriting."),
      { enableHighAccuracy: true, timeout: 12000 },
    );
  };
  const save = async (f: FilialGeo) => {
    const d = draftOf(f);
    const lat = Number(d.lat);
    const lng = Number(d.lng);
    const radiusM = Number(d.radiusM);
    if (!d.lat || !d.lng || Number.isNaN(lat) || Number.isNaN(lng)) { onError("Kenglik va uzunlikni to‘g‘ri kiriting."); return; }
    setBusy(f.id);
    onError("");
    try { await saveFilialGeo(f.id, { lat, lng, radiusM }); setDrafts((all) => { const rest = { ...all }; delete rest[f.id]; return rest; }); await onSaved(); }
    catch (e) { onError((e as Error).message); }
    finally { setBusy(null); }
  };

  return (
    <Section icon={<MapPin size={18} />} title="Filial joylaşuvi" text="Xodim selfi olganda joylaşuvi şu nuqtadan radius içida bölişi kerak. Aks holda yozuv «şubhali» deb belgilanadi. Koordinatani filialda turib «Joylaşuvim» bilan oling.">
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
            <tr><th className="px-3 py-3">Filial</th><th className="px-3 py-3">Kenglik</th><th className="px-3 py-3">Uzunlik</th><th className="px-3 py-3">Radius, m</th><th className="px-3 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filials.map((f) => {
              const d = draftOf(f);
              const missing = f.lat === null || f.lng === null;
              return (
                <tr key={f.id}>
                  <td className="px-3 py-3 font-semibold text-gray-900">{f.name}{missing && <Badge className="ml-2 bg-amber-50 text-amber-700">Kiritilmagan</Badge>}</td>
                  <td className="px-3 py-2"><input value={d.lat} onChange={(e) => patch(f, { lat: e.target.value })} inputMode="decimal" className={`${inputClass} w-36`} placeholder="41.550000" aria-label={`${f.name} kengligi`} /></td>
                  <td className="px-3 py-2"><input value={d.lng} onChange={(e) => patch(f, { lng: e.target.value })} inputMode="decimal" className={`${inputClass} w-36`} placeholder="60.630000" aria-label={`${f.name} uzunligi`} /></td>
                  <td className="px-3 py-2"><input value={d.radiusM} onChange={(e) => patch(f, { radiusM: e.target.value })} inputMode="numeric" className={`${inputClass} w-24`} aria-label={`${f.name} radiusi`} /></td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-2">
                      <button type="button" className={nowrapButton} onClick={() => here(f)}><LocateFixed size={15} /> Joylaşuvim</button>
                      <button type="button" className={primaryButton} onClick={() => void save(f)} disabled={busy === f.id}>Saqlaş</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

type ShiftDraft = { shiftId: string; custom: boolean; start: string; end: string };

function AssignSection({ employees, shifts, onChanged, onError }: { employees: EmployeeListItem[]; shifts: Shift[]; onChanged: () => Promise<void>; onError: (message: string) => void }) {
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [roleShift, setRoleShift] = useState("");
  const [draft, setDraft] = useState<Record<number, ShiftDraft>>({});
  const [saved, setSaved] = useState<number | null>(null);
  const without = useMemo(() => employees.filter((item) => item.shiftId === null), [employees]);
  const positions = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of employees) if (item.positionId && item.positionName) map.set(item.positionId, item.positionName);
    return Array.from(map, ([id, name]) => ({ id: String(id), name })).sort((a, b) => a.name.localeCompare(b.name));
  }, [employees]);
  const [defaults, setDefaults] = useState<Record<number, number | null>>({});
  useEffect(() => {
    getHrStructure().then((all) => setDefaults(Object.fromEntries(all.flatMap((department) => department.positions.map((position) => [position.id, position.shiftId]))))).catch(() => undefined);
  }, [employees]);
  const roleName = positions.find((position) => position.id === roleFilter)?.name ?? "";
  const shiftById = useMemo(() => new Map(shifts.map((shift) => [shift.id, shift])), [shifts]);
  const needle = query.trim().toLowerCase();
  const rows = useMemo(() => employees.filter((item) =>
    (!roleFilter || String(item.positionId) === roleFilter)
    && (!needle || [item.fullName, item.positionName, item.filialName].some((part) => hasText(part, needle)))), [employees, roleFilter, needle]);
  const roleTargets = useMemo(() => employees.filter((item) => String(item.positionId) === roleFilter), [employees, roleFilter]);

  const baseDraft = (item: EmployeeListItem): ShiftDraft => {
    const base = item.shiftId ? shiftById.get(item.shiftId) : undefined;
    return { shiftId: item.shiftId ? String(item.shiftId) : "", custom: item.shiftCustom, start: item.shiftStart ?? base?.startTime ?? "09:00", end: item.shiftEnd ?? base?.endTime ?? "18:00" };
  };
  const current = (item: EmployeeListItem) => draft[item.id] ?? baseDraft(item);
  const patch = (item: EmployeeListItem, change: Partial<ShiftDraft>) => setDraft((all) => {
    const next = { ...(all[item.id] ?? baseDraft(item)), ...change };
    if (change.shiftId !== undefined && change.custom === undefined) {
      const picked = change.shiftId ? shiftById.get(Number(change.shiftId)) : undefined;
      next.custom = false;
      next.start = picked?.startTime ?? next.start;
      next.end = picked?.endTime ?? next.end;
    }
    return { ...all, [item.id]: next };
  });
  const cancel = (id: number) => setDraft((all) => { const next = { ...all }; delete next[id]; return next; });

  const save = async (item: EmployeeListItem) => {
    const value = current(item);
    onError("");
    try {
      await assignShift(item.id, value.shiftId ? Number(value.shiftId) : null, value.shiftId && value.custom ? { startTime: value.start, endTime: value.end } : undefined);
      await onChanged();
      cancel(item.id);
      setSaved(item.id);
      window.setTimeout(() => setSaved((id) => (id === item.id ? null : id)), 2500);
    } catch (e) { onError((e as Error).message); }
  };
  const isDirty = (item: EmployeeListItem) => {
    const value = draft[item.id];
    if (!value) return false;
    const base = baseDraft(item);
    return value.shiftId !== base.shiftId || value.custom !== base.custom || (value.custom && (value.start !== base.start || value.end !== base.end));
  };

  const assignAll = async () => {
    if (!bulk || without.length === 0) return;
    setBusy(true);
    onError("");
    try { for (const item of without) await assignShift(item.id, Number(bulk)); await onChanged(); }
    catch (e) { onError((e as Error).message); }
    finally { setBusy(false); }
  };
  const assignRole = async () => {
    if (!roleFilter || !roleShift || roleTargets.length === 0) return;
    const shift = shiftById.get(Number(roleShift));
    if (!window.confirm(`«${roleName}» roli: ${roleTargets.length} ta xodimga «${shift?.name ?? ""}» smenasi biriktiriladi (avvalgi smena va alohida vaqtlar almaşadi). Shu roldagi yangi xodimlar ham shu smenani oladi. Davom etasizmi?`)) return;
    setBusy(true);
    onError("");
    try { await assignPositionShift(Number(roleFilter), Number(roleShift)); await onChanged(); setRoleShift(""); }
    catch (e) { onError((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <Section icon={<Clock size={18} />} title="Smena biriktirish" text="Smenasi yöq xodimning davomati «Kelmadi» hisoblanmaydi va telefonda ish vaqti körinmaydi."
      action={shifts.length > 0 && without.length > 0 ? (
        <div className="flex items-center gap-2">
          <select value={bulk} onChange={(e) => setBulk(e.target.value)} className={`${inputClass} w-44`} aria-label="Smena">
            <option value="">Smenani tanlang</option>
            {shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}
          </select>
          <button type="button" className={primaryButton} onClick={() => void assignAll()} disabled={!bulk || busy}>Smenasizlarga biriktirish ({without.length})</button>
        </div>
      ) : undefined}>
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <label className="min-w-[220px] flex-1 text-sm font-medium text-gray-700">Qidiruv
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ism, rol yoki filial" className={`${inputClass} mt-1`} />
        </label>
        <label className="w-56 text-sm font-medium text-gray-700">Rol
          <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value); setRoleShift(""); }} className={`${inputClass} mt-1`}>
            <option value="">Hammasi</option>
            {positions.map((position) => <option key={position.id} value={position.id}>{position.name}</option>)}
          </select>
        </label>
      </div>
      {roleFilter && shifts.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-green-50/60 p-3 text-sm">
          <span className="font-semibold text-gray-800">«{roleName}» roli — {roleTargets.length} ta xodim{defaults[Number(roleFilter)] ? ` · odatiy smena: ${shiftById.get(defaults[Number(roleFilter)] as number)?.name ?? "—"}` : ""}:</span>
          <select value={roleShift} onChange={(e) => setRoleShift(e.target.value)} className={`${inputClass} w-48`} aria-label="Rol uçun smena">
            <option value="">Smenani tanlang</option>
            {shifts.map((shift) => <option key={shift.id} value={shift.id}>{shift.name} ({shift.startTime}–{shift.endTime})</option>)}
          </select>
          <button type="button" className={primaryButton} onClick={() => void assignRole()} disabled={!roleShift || busy}>Shu roldagi hammaga biriktirish</button>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
            <tr><th className="px-3 py-3">Xodim</th><th className="px-3 py-3">Filial</th><th className="px-3 py-3">Lavozim</th><th className="px-3 py-3">Smena</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((item) => {
              const value = current(item);
              const dirty = isDirty(item);
              const options = shifts.concat(shifts.some((s) => s.id === item.shiftId) ? [] : (item.shiftId ? [{ id: item.shiftId, name: item.shiftName ?? "Öçirilgan smena" } as Shift] : []));
              return (
                <tr key={item.id} className="align-top">
                  <td className="px-3 py-2 font-semibold text-gray-900">{item.fullName}</td>
                  <td className="px-3 py-2 text-gray-600">{item.filialName ?? "Markaz"}</td>
                  <td className="px-3 py-2 text-gray-600">{item.positionName ?? "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={value.shiftId} onChange={(e) => patch(item, { shiftId: e.target.value })} className={`${inputClass} w-48`} aria-label={`${item.fullName} smenasi`}>
                        <option value="">Smenasiz</option>
                        {options.map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}
                      </select>
                      {value.shiftId && (
                        <label className="flex items-center gap-1.5 text-xs text-gray-600">
                          <input type="checkbox" checked={value.custom} onChange={(e) => patch(item, { custom: e.target.checked })} /> Vaqtini özgartiriş
                        </label>
                      )}
                      {dirty && (
                        <>
                          <button type="button" className={primaryButton} onClick={() => void save(item)}>Saqlaş</button>
                          <button type="button" className={secondaryButton} onClick={() => cancel(item.id)}>Bekor</button>
                        </>
                      )}
                      {saved === item.id && <span className="text-sm font-semibold text-green-600">Saqlandi</span>}
                    </div>
                    {value.shiftId && value.custom && (
                      <div className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                        <TimeInput ariaLabel="Boşlanişi" value={value.start} onChange={(start) => patch(item, { start, custom: true })} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
                        <span>–</span>
                        <TimeInput ariaLabel="Tugaşi" value={value.end} onChange={(end) => patch(item, { end, custom: true })} className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm" />
                      </div>
                    )}
                    {!dirty && item.shiftId && item.shiftStart && (
                      <p className="mt-1 text-xs text-gray-500">{item.shiftStart}–{item.shiftEnd}{item.shiftCustom ? " · alohida vaqt" : ""}</p>
                    )}
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">{employees.length === 0 ? "Xodim yöq. Avval «Xodimlar» tabida qöşing." : "Qidiruv bo‘yicha xodim topilmadi."}</td></tr>}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
