import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DoorOpen, Pencil, Plus, RefreshCw } from "lucide-react";
import { createRoom, getRooms, updateRoom, type Room } from "../services/academicApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, primaryButton, secondaryButton } from "./ui";

export default function RoomsPage() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Room | "new" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRooms(await getRooms());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sinflarni yuklab bo‘lmadi.");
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
      setError(cause instanceof Error ? cause.message : "Sinfni yangilab bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><DoorOpen size={24} /></span>
        <div>
          <h2>Sinflar</h2>
          <p>O‘quv xonalari va sig‘imi. Guruhlar shu xonalarga biriktiriladi.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className={secondaryButton}><RefreshCw size={16} /> Yangilash</button>
          <button type="button" onClick={() => setEditing("new")} className={primaryButton}><Plus size={16} /> Yangi sinf</button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : rooms.length === 0 ? (
          <EmptyState icon={<DoorOpen size={34} />} title="Sinflar hozircha yo‘q" text="Birinchi o‘quv xonasini qo‘shing." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Sinf</th><th className="px-5 py-4">Sig‘im</th><th className="px-5 py-4">Faol guruhlar</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rooms.map((room) => (
                  <tr key={room.id} className={room.isActive ? "" : "opacity-60"}>
                    <td className="px-5 py-4"><strong className="text-gray-900">{room.name}</strong>{room.note && <span className="block text-xs text-gray-500">{room.note}</span>}</td>
                    <td className="px-5 py-4 text-gray-700">{room.capacity} o‘rin</td>
                    <td className="px-5 py-4 text-gray-700">{room.groupCount}</td>
                    <td className="px-5 py-4"><Badge className={room.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}>{room.isActive ? "Faol" : "Yopiq"}</Badge></td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditing(room)} aria-label={`${room.name} ni tahrirlash`} className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-green-50"><Pencil size={14} /></button>
                        <button type="button" onClick={() => void toggleActive(room)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{room.isActive ? "Yopish" : "Ochish"}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && <RoomDialog room={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
    </div>
  );
}

function RoomDialog({ room, onClose, onSaved }: { room: Room | null; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(room?.name ?? "");
  const [capacity, setCapacity] = useState(room?.capacity ?? 20);
  const [note, setNote] = useState(room?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (room) await updateRoom(room.id, { name: name.trim(), capacity, note: note.trim() });
      else await createRoom({ name: name.trim(), capacity, note: note.trim() });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sinfni saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={room ? "Sinfni tahrirlash" : "Yangi sinf"} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">Nomi
        <input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan, 101-xona" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Sig‘im
        <input type="number" required min={1} max={500} value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Izoh
        <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={`mt-1.5 ${inputClass}`} />
      </label>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
    </Dialog>
  );
}
