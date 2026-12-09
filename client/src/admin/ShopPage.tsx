import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Gift, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  createShopItem, deleteShopItem, getShopItems, updateShopItem, type ShopItemAdmin, type ShopItemInput,
} from "../services/academicApi";
import { assetUrl } from "../services/siteApi";
import FileUpload from "./FileUpload";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, inputClass, primaryButton, secondaryButton } from "./ui";

const stockLabel = (stock: number | null) => (stock === null ? "Cheklanmagan" : stock === 0 ? "Tugagan" : `${stock} dona`);

export default function ShopPage() {
  const [items, setItems] = useState<ShopItemAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<ShopItemAdmin | "new" | null>(null);
  const [removing, setRemoving] = useState<ShopItemAdmin | null>(null);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        (!status || item.isActive === (status === "true")) &&
        (!term || item.title.toLowerCase().includes(term) || item.category.toLowerCase().includes(term)),
    );
  }, [items, query, status]);
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setItems(await getShopItems());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sovg‘alarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleActive(item: ShopItemAdmin) {
    setError("");
    try {
      await updateShopItem(item.id, { isActive: !item.isActive });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sovg‘ani yangilab bo‘lmadi.");
    }
  }

  async function confirmRemove(item: ShopItemAdmin) {
    setError("");
    try {
      await deleteShopItem(item.id);
      setRemoving(null);
      await load();
    } catch (cause) {
      setRemoving(null);
      setError(cause instanceof Error ? cause.message : "Sovg‘ani o‘chirib bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><Gift size={24} /></span>
        <div>
          <h2>Do‘kon</h2>
          <p>O‘quvchilar coin evaziga oladigan sovg‘alar. Rasm, narx va ombordagi sonni shu yerda boshqaring.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className={secondaryButton}><RefreshCw size={16} /> Yangilash</button>
          <button type="button" onClick={() => setEditing("new")} className={`${primaryButton} whitespace-nowrap`}><Plus size={16} /> Yangi sovg‘a</button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={(value) => { setQuery(value); setPage(1); }} placeholder="Sovg‘a nomi yoki toifa" label="Sovg‘alarni qidirish" />
        <FilterSelect label="Holati" value={status} onChange={(value) => { setStatus(value); setPage(1); }} options={[{ value: "true", label: "Do‘konda" }, { value: "false", label: "Yashirin" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Gift size={34} />} title={items.length === 0 ? "Sovg‘alar hozircha yo‘q" : "Hech narsa topilmadi"} text={items.length === 0 ? "Birinchi sovg‘ani qo‘shing." : "Filtr yoki qidiruvni o‘zgartirib ko‘ring."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Sovg‘a</th><th className="px-5 py-4">Narx</th><th className="px-5 py-4">Ombor</th><th className="px-5 py-4">Olingan</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((item) => (
                  <tr key={item.id} className={item.isActive ? "" : "opacity-60"}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-gray-50 text-gray-300">
                          {item.imageUrl ? <img src={assetUrl(item.imageUrl)} alt="" className="h-full w-full object-cover" /> : <Gift size={20} />}
                        </span>
                        <span className="min-w-0">
                          <strong className="block truncate text-gray-900">{item.title}</strong>
                          <span className="block truncate text-xs text-gray-500">{[item.category, item.description].filter(Boolean).join(" · ") || "—"}</span>
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-4 font-semibold text-gray-900">{item.costCoins} coin</td>
                    <td className="px-5 py-4 text-gray-700">{stockLabel(item.stock)}</td>
                    <td className="px-5 py-4 text-gray-700">{item.purchaseCount}</td>
                    <td className="px-5 py-4"><Badge className={item.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}>{item.isActive ? "Do‘konda" : "Yashirin"}</Badge></td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditing(item)} aria-label={`${item.title} ni tahrirlash`} className="rounded-lg border border-gray-200 bg-white p-2 text-gray-700 hover:bg-green-50"><Pencil size={14} /></button>
                        <button type="button" onClick={() => void toggleActive(item)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{item.isActive ? "Yashirish" : "Ko‘rsatish"}</button>
                        <button type="button" onClick={() => setRemoving(item)} aria-label={`${item.title} ni o‘chirish`} className="rounded-lg border border-gray-200 bg-white p-2 text-red-600 hover:bg-red-50"><Trash2 size={14} /></button>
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

      {editing && <ShopItemDialog item={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
      {removing && (
        <Dialog title="Sovg‘ani o‘chirasizmi?" onClose={() => setRemoving(null)}
          description={removing.purchaseCount > 0 ? "Bu sovg‘a olingan, shuning uchun o‘chirilmaydi, do‘kondan yashiriladi. Xaridlar tarixi saqlanadi." : "Sovg‘a va uning rasmi butunlay o‘chiriladi."}>
          <div className="flex gap-2">
            <button type="button" onClick={() => setRemoving(null)} className={`${secondaryButton} flex-1 justify-center`}>Bekor qilish</button>
            <button type="button" onClick={() => void confirmRemove(removing)} className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700">{removing.purchaseCount > 0 ? "Yashirish" : "O‘chirish"}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function ShopItemDialog({ item, onClose, onSaved }: { item: ShopItemAdmin | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(item?.title ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [costCoins, setCostCoins] = useState(item?.costCoins ?? 100);
  const [category, setCategory] = useState(item?.category ?? "");
  const [limited, setLimited] = useState(item ? item.stock !== null : false);
  const [stock, setStock] = useState(item?.stock ?? 10);
  const [imageUrl, setImageUrl] = useState(item?.imageUrl ?? "");
  const [isActive, setIsActive] = useState(item?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const input: ShopItemInput = {
      title: title.trim(), description: description.trim(), costCoins, category: category.trim(),
      stock: limited ? stock : null, imageUrl, isActive,
    };
    try {
      if (item) await updateShopItem(item.id, input);
      else await createShopItem(input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sovg‘ani saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={item ? "Sovg‘ani tahrirlash" : "Yangi sovg‘a"} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      <FileUpload kind="image" label="Rasm" value={imageUrl} onChange={setImageUrl} aspect="aspect-square" />
      <label className="block text-sm font-semibold text-gray-700">Nomi
        <input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan, Kitob" className={`mt-1.5 ${inputClass}`} />
      </label>
      <label className="block text-sm font-semibold text-gray-700">Tavsif
        <input maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Qisqacha: nima beriladi" className={`mt-1.5 ${inputClass}`} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-gray-700">Narxi (coin)
          <input type="number" required min={1} max={1000000} value={costCoins} onChange={(e) => setCostCoins(Number(e.target.value))} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Toifa
          <input maxLength={60} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Imtiyoz, Sovg‘a…" className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <div>
        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
          <input type="checkbox" checked={limited} onChange={(e) => setLimited(e.target.checked)} /> Ombordagi sonni cheklash
        </label>
        {limited && (
          <input type="number" required min={0} max={100000} value={stock} onChange={(e) => setStock(Number(e.target.value))} aria-label="Ombordagi son" className={`mt-2 ${inputClass}`} />
        )}
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
        <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Do‘konda ko‘rinsin
      </label>
      <button type="submit" disabled={saving} className={`${primaryButton} w-full justify-center`}>{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
    </Dialog>
  );
}
