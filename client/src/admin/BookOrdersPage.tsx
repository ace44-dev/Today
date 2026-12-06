import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Printer, RefreshCw, X } from "lucide-react";
import {
  changeBookOrderStatus,
  createBookOrder,
  getBookOrder,
  getBookOrderCounts,
  getBookOrdersPage,
  getBooks,
  setBookOrderPayment,
  setBookOrderPricing,
  type Book,
  type BookOrder,
  type BookOrderDetail,
  type OrderStatus,
  type PaymentStatus,
} from "../services/booksApi";
import { getAdminUser, getUserRole, type AppRole } from "../services/auth";
import { formatIsoDate } from "../services/dates";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote, formatDate } from "./studentUi";

const STATUS_META: Record<OrderStatus, { label: string; badge: string; action: string }> = {
  new: { label: "Yangi", badge: "bg-orange-50 text-orange-700", action: "" },
  accepted: { label: "Qabul qilindi", badge: "bg-blue-50 text-blue-700", action: "Qabul qilish" },
  printing: { label: "Bosilmoqda", badge: "bg-purple-50 text-purple-700", action: "Bosishni boshlash" },
  ready: { label: "Tayyor", badge: "bg-green-50 text-green-700", action: "Tayyor deb belgilash" },
  delivering: { label: "Yetkazilmoqda", badge: "bg-sky-50 text-sky-700", action: "Yetkazishga berish" },
  delivered: { label: "Yetkazildi", badge: "bg-gray-100 text-gray-700", action: "Yetkazildi" },
  cancelled: { label: "Bekor qilindi", badge: "bg-red-50 text-red-700", action: "Bekor qilish" },
};

const PAYMENT_META: Record<PaymentStatus, { label: string; badge: string }> = {
  unpaid: { label: "To‘lanmagan", badge: "bg-red-50 text-red-700" },
  partial: { label: "Qisman", badge: "bg-orange-50 text-orange-700" },
  paid: { label: "To‘langan", badge: "bg-green-50 text-green-700" },
};

// Serverdagi qoidalar bilan bir xil: qaysi holatdan qayerga va kim o'tkaza oladi.
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ["accepted", "cancelled"],
  accepted: ["printing", "cancelled"],
  printing: ["ready"],
  ready: ["delivering", "delivered"],
  delivering: ["delivered"],
  delivered: [],
  cancelled: [],
};
const ROLE_TARGETS: Record<AppRole, OrderStatus[]> = {
  superadmin: ["accepted", "printing", "ready", "delivering", "delivered", "cancelled"],
  manager: ["cancelled", "delivered"],
  publisher: ["accepted", "printing", "ready", "delivering", "delivered"],
  examiner: [],
  teacher: [],
  author: [],
  yurist: [],
  warehouse: ["cancelled", "delivered"],
  branch: ["cancelled", "delivered"],
  tablet: [],
};

const FILTERS: { value: OrderStatus | "active" | "all"; label: string }[] = [
  { value: "active", label: "Jarayonda" },
  { value: "delivered", label: "Yetkazilgan" },
  { value: "cancelled", label: "Bekor qilingan" },
  { value: "all", label: "Hammasi" },
];

const money = (value: number) => `${new Intl.NumberFormat("uz-UZ").format(value)} so‘m`;
const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

function Badge({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${className}`}>{children}</span>;
}

export default function BookOrdersPage() {
  const role = getUserRole() ?? "superadmin";
  const canCreate = role === "superadmin" || role === "manager";

  const [filter, setFilter] = useState<OrderStatus | "active" | "all">("active");
  const [query, setQuery] = useState("");
  const [payment, setPayment] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const search = useDebounced(query.trim());

  const list = usePagedList<BookOrder>(
    (page, pageSize) =>
      getBookOrdersPage({ page, pageSize, q: search, payment, status: filter === "all" ? "" : filter }),
    [search, payment, filter],
  );
  const { items: visible, loading, total } = list;
  const error = list.error;
  const hasFilters = Boolean(search || payment);

  const loadCounts = useCallback(async () => {
    try {
      setCounts(await getBookOrderCounts());
    } catch {
      /* hisoblagichlar ixtiyoriy */
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const load = () => {
    list.reload();
    void loadCounts();
  };

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><Printer size={24} /></span>
        <div>
          <h2>Kitob buyurtmalari</h2>
          <p>Tipografiyaga buyurtma, bosib chiqarish jarayoni, narx va to‘lov.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilash
          </button>
          {canCreate && (
            <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
              <Plus size={16} /> Yangi buyurtma
            </button>
          )}
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((chip) => (
          <button
            key={chip.value}
            type="button"
            aria-pressed={filter === chip.value}
            onClick={() => setFilter(chip.value)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${filter === chip.value ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}
          >
            {chip.label} <span className="opacity-70">{counts[chip.value] ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="№, mijoz yoki filial" label="Buyurtmalarni qidirish" />
        <FilterSelect label="To‘lov" value={payment} onChange={setPayment} options={[{ value: "unpaid", label: "To‘lanmagan" }, { value: "partial", label: "Qisman" }, { value: "paid", label: "To‘langan" }]} />
      </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <Printer className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{hasFilters ? "Hech narsa topilmadi" : "Buyurtmalar yo‘q"}</h3>
            <p className="mt-2 text-sm text-gray-500">{hasFilters ? "Filtr yoki qidiruvni o‘zgartirib ko‘ring." : canCreate ? "“Yangi buyurtma” tugmasi bilan birinchi buyurtmani bering." : "Yangi buyurtma kelganda shu yerda ko‘rinadi."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">№</th><th className="px-5 py-4">Tarkibi</th><th className="px-5 py-4">Muddat</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Summa</th><th className="px-5 py-4">To‘lov</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((order) => (
                  <tr key={order.id}>
                    <td className="px-5 py-4 font-bold text-gray-900">#{order.id}<span className="block text-xs font-normal text-gray-500">{formatDate(order.createdAt)}</span></td>
                    <td className="px-5 py-4 text-gray-700">{order.itemCount} xil · {order.totalQuantity} dona<span className="block text-xs text-gray-500">{[order.branch, order.customerName || order.createdByName].filter(Boolean).join(" · ")}</span></td>
                    <td className="whitespace-nowrap px-5 py-4 text-gray-700">{formatIsoDate(order.dueDate)}</td>
                    <td className="px-5 py-4"><Badge className={STATUS_META[order.status].badge}>{STATUS_META[order.status].label}</Badge></td>
                    <td className="whitespace-nowrap px-5 py-4 text-gray-700">{order.unpricedItems > 0 ? <span className="text-xs text-orange-600">Narx kiritilmagan</span> : money(order.total)}</td>
                    <td className="px-5 py-4">{order.unpricedItems > 0 ? <span className="text-xs text-gray-400">—</span> : <Badge className={PAYMENT_META[order.paymentStatus].badge}>{PAYMENT_META[order.paymentStatus].label}</Badge>}</td>
                    <td className="px-5 py-4"><button type="button" onClick={() => setOpenId(order.id)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50">Ochish</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {creating && (
        <CreateOrderDialog
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            void load();
            setOpenId(id);
          }}
        />
      )}
      {openId !== null && <OrderDialog id={openId} role={role} onClose={() => setOpenId(null)} onChanged={() => void load()} />}
    </div>
  );
}

function CreateOrderDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const [books, setBooks] = useState<Book[] | null>(null);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [dueDate, setDueDate] = useState("");
  const [note, setNote] = useState("");
  const [branch, setBranch] = useState(() => getAdminUser()?.branchName ?? "");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getBooks()
      .then((all) => setBooks(all.filter((b) => b.isActive)))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Kitoblarni yuklab bo‘lmadi."));
  }, []);

  const items = Object.entries(quantities)
    .map(([bookId, q]) => ({ bookId: Number(bookId), quantity: Math.floor(Number(q)) }))
    .filter((item) => item.quantity > 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const order = await createBookOrder({
        items,
        dueDate: dueDate || undefined,
        note: note.trim() || undefined,
        branch: branch.trim() || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
      });
      onCreated(order.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Buyurtmani yuborib bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Yangi buyurtma" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Yangi buyurtma</h3>
          <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
        </div>
        <ErrorNote message={error} />

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-gray-700">Kitoblar va soni</legend>
          {!books ? (
            <p className="text-sm text-gray-500">Yuklanmoqda…</p>
          ) : books.length === 0 ? (
            <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-500">Katalogda faol kitob yo‘q. Avval “Kitoblar” bo‘limida kitob qo‘shing.</p>
          ) : (
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
              {books.map((book) => (
                <li key={book.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <label htmlFor={`qty-${book.id}`} className="text-sm text-gray-900">
                    <strong>{book.title}</strong>
                    <span className="block text-xs text-gray-500">{[book.subject, book.grade].filter(Boolean).join(" · ")}</span>
                  </label>
                  <input id={`qty-${book.id}`} type="number" min={0} max={1000000} placeholder="0" value={quantities[book.id] ?? ""} onChange={(e) => setQuantities((q) => ({ ...q, [book.id]: e.target.value }))} className="w-24 rounded-lg border border-gray-200 px-3 py-2 text-right text-sm outline-none focus:border-green-500" />
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-700">Filial <span className="font-normal text-gray-400">(ixtiyoriy)</span>
            <input maxLength={120} value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="Markaz" className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-sm font-semibold text-gray-700">O‘quvchi / mijoz <span className="font-normal text-gray-400">(ixtiyoriy)</span>
            <input maxLength={180} value={customerName} onChange={(e) => setCustomerName(e.target.value)} className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-gray-700">Telefon <span className="font-normal text-gray-400">(ixtiyoriy)</span>
          <input maxLength={40} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="+998 90 123 45 67" className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Kerak bo‘lish muddati
          <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block text-sm font-semibold text-gray-700">Izoh
          <textarea rows={2} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <button type="submit" disabled={saving || items.length === 0} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
          {saving ? "Yuborilmoqda…" : `Buyurtma berish${items.length ? ` (${items.length} xil)` : ""}`}
        </button>
      </form>
    </div>
  );
}

function OrderDialog({ id, role, onClose, onChanged }: { id: number; role: AppRole; onClose: () => void; onChanged: () => void }) {
  const [order, setOrder] = useState<BookOrderDetail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [paid, setPaid] = useState("");
  const [note, setNote] = useState("");

  const apply = useCallback((next: BookOrderDetail) => {
    setOrder(next);
    setPrices(Object.fromEntries(next.items.map((i) => [i.id, i.unitPrice === null ? "" : String(i.unitPrice)])));
    setPaid(String(next.paidAmount));
    onChanged();
  }, [onChanged]);

  useEffect(() => {
    getBookOrder(id)
      .then((loaded) => {
        setOrder(loaded);
        setPrices(Object.fromEntries(loaded.items.map((i) => [i.id, i.unitPrice === null ? "" : String(i.unitPrice)])));
        setPaid(String(loaded.paidAmount));
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Buyurtmani ochib bo‘lmadi."));
  }, [id]);

  async function run(action: () => Promise<BookOrderDetail>, onDone?: () => void) {
    setBusy(true);
    setError("");
    try {
      apply(await action());
      onDone?.();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Amal bajarilmadi.");
    } finally {
      setBusy(false);
    }
  }

  const closed = order?.status === "delivered" || order?.status === "cancelled";
  const canPrice = !!order && !closed;
  const canPay = (role === "superadmin" || role === "manager") && !!order && order.status !== "cancelled";
  const nextStatuses = order ? TRANSITIONS[order.status].filter((s) => ROLE_TARGETS[role].includes(s)) : [];

  const draftTotal = order
    ? order.items.reduce((sum, item) => sum + item.quantity * (Number(prices[item.id]) || 0), 0)
    : 0;
  const pricesChanged = !!order && order.items.some((i) => String(i.unitPrice ?? "") !== (prices[i.id] ?? ""));

  function savePrices() {
    if (!order) return;
    const entries = order.items
      .filter((i) => (prices[i.id] ?? "") !== "")
      .map((i) => ({ itemId: i.id, unitPrice: Number(prices[i.id]) }));
    void run(() => setBookOrderPricing(order.id, entries));
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Buyurtma" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Buyurtma #{id}</h3>
            {order && <p className="text-sm text-gray-500">{formatDate(order.createdAt)}{order.branch ? ` · ${order.branch}` : ""}{order.customerName ? ` · ${order.customerName}` : order.createdByName ? ` · ${order.createdByName}` : ""}{order.dueDate ? ` · muddat: ${formatIsoDate(order.dueDate)}` : ""}</p>}
          </div>
          <div className="flex items-center gap-2">
            {order && <Badge className={STATUS_META[order.status].badge}>{STATUS_META[order.status].label}</Badge>}
            <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
          </div>
        </div>

        <ErrorNote message={error} />
        {!order ? (
          !error && <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : (
          <div className="space-y-5">
            {order.note && <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700">{order.note}</p>}

            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr><th className="px-4 py-3">Kitob</th><th className="px-4 py-3 text-right">Soni</th><th className="px-4 py-3 text-right">Narxi (dona)</th><th className="px-4 py-3 text-right">Jami</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-4 py-3"><strong className="text-gray-900">{item.title}</strong><span className="block text-xs text-gray-500">{[item.subject, item.grade].filter(Boolean).join(" · ")}</span></td>
                      <td className="px-4 py-3 text-right text-gray-700">{item.quantity}</td>
                      <td className="px-4 py-3 text-right">
                        {canPrice ? (
                          <input aria-label={`${item.title} narxi`} type="number" min={0} step="0.01" value={prices[item.id] ?? ""} onChange={(e) => setPrices((p) => ({ ...p, [item.id]: e.target.value }))} placeholder="0" className="w-28 rounded-lg border border-gray-200 px-2.5 py-1.5 text-right text-sm outline-none focus:border-green-500" />
                        ) : (
                          <span className="text-gray-700">{item.unitPrice === null ? "—" : money(item.unitPrice)}</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-gray-700">{item.unitPrice === null ? "—" : money(item.quantity * item.unitPrice)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 font-bold text-gray-900">
                    <td className="px-4 py-3" colSpan={3}>Jami</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">{money(pricesChanged ? draftTotal : order.total)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {canPrice && (
              <button type="button" disabled={busy || !pricesChanged} onClick={savePrices} className="rounded-xl border border-green-600 px-4 py-2.5 text-sm font-semibold text-green-700 hover:bg-green-50 disabled:opacity-40">Narxlarni saqlash</button>
            )}

            <section className="rounded-xl border border-gray-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-gray-900">To‘lov</h4>
                {order.unpricedItems === 0 && <Badge className={PAYMENT_META[order.paymentStatus].badge}>{PAYMENT_META[order.paymentStatus].label}</Badge>}
              </div>
              {order.unpricedItems > 0 ? (
                <p className="mt-2 text-sm text-gray-500">To‘lov kiritish uchun barcha kitoblar narxini kiriting.</p>
              ) : (
                <p className="mt-2 text-sm text-gray-700">To‘langan: <strong>{money(order.paidAmount)}</strong> / {money(order.total)}{order.total > order.paidAmount && <span className="text-gray-500"> · qoldi {money(order.total - order.paidAmount)}</span>}</p>
              )}
              {canPay && order.unpricedItems === 0 && (
                <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(() => setBookOrderPayment(order.id, Number(paid) || 0)); }}>
                  <input aria-label="To‘langan summa" type="number" min={0} max={order.total} step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} className={inputClass} />
                  <button type="submit" disabled={busy} className="whitespace-nowrap rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">Saqlash</button>
                </form>
              )}
            </section>

            {nextStatuses.length > 0 && (
              <section className="rounded-xl border border-gray-200 p-4">
                <h4 className="mb-2 text-sm font-bold text-gray-900">Holatni o‘zgartirish</h4>
                <input aria-label="Izoh (ixtiyoriy)" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} placeholder="Izoh (ixtiyoriy)" className={`mb-3 ${inputClass}`} />
                <div className="flex flex-wrap gap-2">
                  {nextStatuses.map((status) => (
                    <button key={status} type="button" disabled={busy} onClick={() => void run(() => changeBookOrderStatus(order.id, status, note.trim()), () => setNote(""))} className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${status === "cancelled" ? "border border-red-200 text-red-600 hover:bg-red-50" : "bg-green-600 text-white hover:bg-green-700"}`}>
                      {STATUS_META[status].action}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h4 className="mb-2 text-sm font-bold text-gray-900">Tarix</h4>
              <ol className="space-y-2">
                {order.events.map((event) => (
                  <li key={event.id} className="flex gap-3 text-sm">
                    <span className="mt-1.5 h-2 w-2 flex-none rounded-full bg-green-500" aria-hidden="true" />
                    <div>
                      <strong className="text-gray-900">{STATUS_META[event.status].label}</strong>
                      <span className="text-gray-500"> · {formatDate(event.createdAt)}{event.userName ? ` · ${event.userName}` : ""}</span>
                      {event.note && <p className="text-gray-600">{event.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
