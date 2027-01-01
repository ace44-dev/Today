import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { DoorOpen, Pencil, Plus, RefreshCw } from "lucide-react";
import { createRoom, getRooms, updateRoom, type Room } from "../services/academicApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, primaryButton, secondaryButton } from "./ui";
import { hasText } from "../lib/alphabetFold";

export default function RoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Room | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Xonalar soni oz, shuning uchun qidiruv va sahifalash brauzerda bajariladi.
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rooms.filter(
      (room) =>
        (!status || room.isActive === (status === "true")) &&
        (!term || hasText(room.name, term) || hasText((room.note ?? ""), term)),
    );
  }, [rooms, query, status]);
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRooms(await getRooms());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sinflarni yuklab bölmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleActive(room: Room) {
    setError("");
    try {
      await updateRoom(room.id, { isActive: !room.isActive });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sinfni yangilab bölmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><DoorOpen size={24} /></span>
        <div>
          <h2>Sinflar</h2>
          <p>Öquv xonalari va siğimi. Guruhlar şu xonalarga biriktiriladi.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className={secondaryButton}><RefreshCw size={16} /> Yangilaş</button>
          <button type="button" onClick={() => setEditing("new")} className={primaryButton}><Plus size={16} /> Yangi sinf</button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder="Sinf nomi yoki izoh" label="Sinflarni qidiriş" />
        <FilterSelect label="Holati" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "true", label: "Faol" }, { value: "false", label: "Yopiq" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<DoorOpen size={34} />} title={rooms.length === 0 ? "Sinflar hozirça yöq" : "Heç narsa topilmadi"} text={rooms.length === 0 ? "Birinçi öquv xonasini qöşing." : "Filtr yoki qidiruvni özgartirib köring."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Sinf</th><th className="px-5 py-4">Siğim</th><th className="px-5 py-4">Faol guruhlar</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((room) => (
                  <tr key={room.id} className={room.isActive ? "" : "opacity-60"}>
                    <td className="px-5 py-4"><strong className="text-gray-900">{room.name}</strong>{room.isCabin && <Badge className="ml-2 bg-violet-50 text-violet-700">Support kabinasi</Badge>}{room.note && <span className="block text-xs text-gray-500">{room.note}</span>}</td>
                    <td className="px-5 py-4 text-gray-700">{room.capacity} örin</td>
                    <td className="px-5 py-4 text-gray-700">{room.groupCount}</td>
                    <td className="px-5 py-4"><Badge className={room.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}>{room.isActive ? "Faol" : "Yopiq"}</Badge></td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditing(room)} aria-label={`${room.name} ni tahrirlaş`} className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-green-50"><Pencil size={14} /></button>
                        <button type="button" onClick={() => void toggleActive(room)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{room.isActive ? "Yopiş" : "Oçiş"}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={currentPage} pageSize={pageSize} total={filtered.length} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
      </div>

      {editing && <RoomDialog room={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
    </div>
  );
}

function RoomDialog({ room, onClose, onSaved }: { room: Room | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room?.capacity ?? 20);
  const [isCabin, setIsCabin] = useState(room?.isCabin ?? false);
  const [note, setNote] = useState(room?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (room) await updateRoom(room.id, { name: name.trim(), capacity, note: note.trim(), isCabin });
      else await createRoom({ name: name.trim(), capacity, note: note.trim(), isCabin });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sinfni saqlab bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={room ? "Sinfni tahrirlaş" : "Yangi sinf"} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">Nomi
        <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan, 101-xona" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Siğim
        <input type="number" required min={1} max={isCabin ? 5 : 500} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="flex items-start gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={isCabin} onChange={(e) => { setIsCabin(e.target.checked); if (e.target.checked && capacity > 5) setCapacity(5); }} className="mt-0.5 h-4 w-4 accent-green-700" />
        <span><b>Support kabinasi</b><span className="block text-xs text-gray-500">Support darslari uçun kiçik xona: köpi bilan 5 öquvçi (individual dars).</span></span>
      </label>
      <label className="block text-sm font-semibold text-gray-700">Izoh
        <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlaş"}</button>
    </Dialog>
  );
}
