import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Clock, LocateFixed, MapPin, Pencil, Plus, Settings2, Users } from "lucide-react";
import {
  assignShift, createShift, listEmployees, listFilialGeo, listShifts, saveFilialGeo, updateShift,
  type EmployeeListItem, type FilialGeo, type Shift, type ShiftInput,
} from "../services/hrApi";
import HrPaySettings from "./HrPaySettings";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const TABS = [
  { id: "pay", label: "Maoş va sinov", icon: Banknote },
  { id: "shifts", label: "Smenalar", icon: Clock },
  { id: "assign", label: "Kim qaysi smenada", icon: Users },
  { id: "geo", label: "Filial joylaşuvi", icon: MapPin },
] as const;
type TabId = (typeof TABS)[number]["id"];

const nowrapButton = `${secondaryButton} whitespace-nowrap`;

const DAYS = ["Du", "Se", "Çö", "Pa", "Ju", "Şa", "Ya"];
const emptyShift: ShiftInput = { name: "", startTime: "09:00", endTime: "18:00", graceMin: 10, workDays: [1, 2, 3, 4, 5, 6], isActive: true };

/** HR sozlamalari: smenalar, filial joylaşuvi (davomat radiusi) va xodimlarga smena biriktirish. */
export default function HrSettingsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [filials, setFilials] = useState<FilialGeo[]>([]);
  const [employees, setEmployees] = useState<EmployeeListItem[]>([]);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ id: number | null; value: ShiftInput } | null>(null);
  const [tab, setTab] = useState<TabId>("pay");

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
      <PageHeader icon={<Settings2 size={20} />} title="Xodimlar (HR)" description="Davomat qoidalari: ish vaqti, filial joylaşuvi va kim qaysi smenada ekani." />
      <ErrorNote message={error} />

      <div className="mb-5 flex flex-wrap gap-1.5" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${tab === id ? "bg-gray-900 text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
            <Icon size={15} />{label}
          </button>
        ))}
      </div>

      {tab === "pay" && <HrPaySettings />}
      {tab === "shifts" && (
        <ShiftsSection shifts={shifts} onAdd={() => setDialog({ id: null, value: emptyShift })} onEdit={(shift) => setDialog({ id: shift.id, value: { name: shift.name, startTime: shift.startTime, endTime: shift.endTime, graceMin: shift.graceMin, workDays: shift.workDays, isActive: shift.isActive } })} />
      )}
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

function ShiftsSection({ shifts, onAdd, onEdit }: { shifts: Shift[]; onAdd: () => void; onEdit: (shift: Shift) => void }) {
  return (
    <Section icon={<Clock size={18} />} title="Smenalar" text="Ish vaqti va imtiyoz daqiqasi: şu vaqtgacha kelgan xodim kech qolgan hisoblanmaydi." action={<button type="button" className={primaryButton} onClick={onAdd}><Plus size={16} /> Smena qöşiş</button>}>
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        {shifts.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-gray-500">Hali smena yöq. Birinçi smenani qöşing, keyin xodimlarga biriktiring.</p>
        ) : (
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr><th className="px-3 py-3">Nomi</th><th className="px-3 py-3">Vaqt</th><th className="px-3 py-3">Imtiyoz</th><th className="px-3 py-3">Ish künlari</th><th className="px-3 py-3">Xodimlar</th><th className="px-3 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shifts.map((shift) => (
                <tr key={shift.id} className={shift.isActive ? "" : "opacity-50"}>
                  <td className="px-3 py-3 font-semibold text-gray-900">{shift.name}{!shift.isActive && <Badge className="ml-2 bg-gray-100 text-gray-500">Öçiq</Badge>}</td>
                  <td className="whitespace-nowrap px-3 py-3 tabular-nums">{shift.startTime}–{shift.endTime}</td>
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toggle = (day: number) => setForm((f) => ({ ...f, workDays: f.workDays.includes(day) ? f.workDays.filter((d) => d !== day) : [...f.workDays, day].sort() }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = { ...form, name: form.name.trim(), graceMin: Number(form.graceMin) };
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
          <input required type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={`${inputClass} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">Tugaşi
          <input required type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={`${inputClass} mt-1`} />
        </label>
        <label className="block text-sm font-medium text-gray-700">Imtiyoz, daq
          <input required type="number" min={0} max={120} value={form.graceMin} onChange={(e) => setForm({ ...form, graceMin: Number(e.target.value) })} className={`${inputClass} mt-1`} />
        </label>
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

function AssignSection({ employees, shifts, onChanged, onError }: { employees: EmployeeListItem[]; shifts: Shift[]; onChanged: () => Promise<void>; onError: (message: string) => void }) {
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);
  const without = useMemo(() => employees.filter((item) => item.shiftId === null), [employees]);

  const assign = async (employeeId: number, value: string) => {
    onError("");
    try { await assignShift(employeeId, value ? Number(value) : null); await onChanged(); } catch (e) { onError((e as Error).message); }
  };
  const assignAll = async () => {
    if (!bulk || without.length === 0) return;
    setBusy(true);
    onError("");
    try { for (const item of without) await assignShift(item.id, Number(bulk)); await onChanged(); }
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
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
            <tr><th className="px-3 py-3">Xodim</th><th className="px-3 py-3">Filial</th><th className="px-3 py-3">Lavozim</th><th className="px-3 py-3">Smena</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {employees.map((item) => (
              <tr key={item.id}>
                <td className="px-3 py-2 font-semibold text-gray-900">{item.fullName}</td>
                <td className="px-3 py-2 text-gray-600">{item.filialName ?? "Markaz"}</td>
                <td className="px-3 py-2 text-gray-600">{item.positionName ?? "—"}</td>
                <td className="px-3 py-2">
                  <select value={item.shiftId ?? ""} onChange={(e) => void assign(item.id, e.target.value)} className={`${inputClass} w-48`} aria-label={`${item.fullName} smenasi`}>
                    <option value="">Smenasiz</option>
                    {shifts.concat(shifts.some((s) => s.id === item.shiftId) ? [] : (item.shiftId ? [{ id: item.shiftId, name: item.shiftName ?? "Öçirilgan smena" } as Shift] : [])).map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}
                  </select>
                </td>
              </tr>
            ))}
            {employees.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-500">Xodim yöq. Avval «Xodimlar» tabida qöşing.</td></tr>}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
