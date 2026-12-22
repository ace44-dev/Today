import { useState, type FormEvent } from "react";
import { BookMarked, Pencil, Plus, RefreshCw } from "lucide-react";
import { createBook, getBooksPage, updateBook, type Book } from "../services/booksApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { Dialog } from "./ui";
import { ErrorNote } from "./studentUi";
import FileUpload from "./FileUpload";
import { assetUrl } from "../services/siteApi";
import MoneyInput from '../components/MoneyInput';

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

export default function BooksPage() {
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<Book | "new" | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<Book>(
    (page, pageSize) => getBooksPage({ page, pageSize, q: search, active }),
    [search, active],
  );
  const { items: books, loading, total, reload: load } = list;
  const error = actionError || list.error;
  const hasFilters = Boolean(search || active);

  async function toggleActive(book: Book) {
    setActionError("");
    try {
      await updateBook(book.id, { isActive: !book.isActive });
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Kitobni yangilab bölmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><BookMarked size={24} /></span>
        <div>
          <h2>Kitoblar</h2>
          <p>Tipografiyaga buyurtma beriş mumkin bölgan kitoblar katalogi.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilaş
          </button>
          <button type="button" onClick={() => setEditing("new")} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi kitob
          </button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Nomi yoki fan" label="Kitoblarni qidiriş" />
        <FilterSelect label="Holati" value={active} onChange={setActive} options={[{ value: "true", label: "Faol" }, { value: "false", label: "Arxivda" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && books.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : books.length === 0 ? (
          <div className="p-10 text-center">
            <BookMarked className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{hasFilters ? "Heç narsa topilmadi" : "Kitoblar hozirça yöq"}</h3>
            <p className="mt-2 text-sm text-gray-500">{hasFilters ? "Filtr yoki qidiruvni özgartirib köring." : "Buyurtma beriş uçun avval kitobni katalogga qöşing."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Kitob</th><th className="px-5 py-4">Fan</th><th className="px-5 py-4">Olish / sotish narxi</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {books.map((book) => (
                  <tr key={book.id} className={book.isActive ? "" : "opacity-60"}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        {book.coverImage ? (
                          <img src={assetUrl(book.coverImage)} alt="" loading="lazy" className="h-28 w-20 shrink-0 rounded-lg border border-gray-200 bg-gray-50 object-contain shadow-sm" />
                        ) : (
                          <span className="grid h-28 w-20 shrink-0 place-items-center rounded-lg bg-gray-100 text-gray-300"><BookMarked size={22} /></span>
                        )}
                        <div>
                          <strong className="block text-base text-gray-900">{book.title}</strong>
                          {book.fileUrl && <a href={assetUrl(book.fileUrl)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-green-700 hover:underline">PDF</a>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-gray-700">{book.subject || "—"}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-gray-700">
                      {book.price === null ? "—" : (
                        <>
                          <div>{new Intl.NumberFormat("uz-UZ").format(book.price)} söm <span className="text-xs text-gray-400">olish</span></div>
                          <div className="font-semibold text-gray-900">{new Intl.NumberFormat("uz-UZ").format(book.salePrice ?? book.price)} söm <span className="text-xs font-normal text-gray-400">sotish</span></div>
                          {book.salePrice != null && book.salePrice !== book.price && <div className={`text-xs font-semibold ${book.salePrice > book.price ? "text-green-700" : "text-red-600"}`}>Foyda {new Intl.NumberFormat("uz-UZ").format(book.salePrice - book.price)} söm{book.salePrice > 0 ? ` · ${Math.round(((book.salePrice - book.price) / book.salePrice) * 100)}%` : ""}</div>}
                        </>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${book.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>{book.isActive ? "Faol" : "Arxivda"}</span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditing(book)} aria-label={`${book.title} ni tahrirlaş`} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50"><Pencil size={13} /> Tahrirlaş</button>
                        <button type="button" onClick={() => void toggleActive(book)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{book.isActive ? "Arxivlaş" : "Faollaştiriş"}</button>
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
        <BookDialog
          book={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void load();
          }}
        />
      )}
    </div>
  );
}

function BookDialog({ book, onClose, onSaved }: { book: Book | null; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(book?.title ?? "");
  const [subject, setSubject] = useState(book?.subject ?? "");
  const [price, setPrice] = useState(book?.price != null ? String(book.price) : "");
  const [salePrice, setSalePrice] = useState(book?.salePrice != null ? String(book.salePrice) : "");
  const [coverImage, setCoverImage] = useState(book?.coverImage?.startsWith("/uploads/") ? book.coverImage : "");
  const [fileUrl, setFileUrl] = useState(book?.fileUrl ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const input = {
      title: title.trim(),
      subject: subject.trim(),
      // Nashriyot kiritgan data URL muqovaga tegmaymiz: faqat yuklangan fayl o'zgarganda yuboriladi.
      ...(coverImage || book?.coverImage?.startsWith("/uploads/") ? { coverImage } : {}),
      fileUrl,
      ...(price !== "" ? { price: Number(price) } : {}),
      ...(salePrice !== "" ? { salePrice: Number(salePrice) } : {}),
    };
    try {
      if (book) await updateBook(book.id, input);
      else await createBook(input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kitobni saqlab bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title={book ? "Kitobni tahrirlaş" : "Yangi kitob"} onClose={onClose} onSubmit={submit}>
        <ErrorNote message={error} />
        <FileUpload kind="image" label="Muqova rasmi" value={coverImage} onChange={setCoverImage} aspect="aspect-[3/4]" />
        <label className="block text-sm font-semibold text-gray-700">Nomi
          <input required minLength={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-700">Fan
            <input maxLength={100} value={subject} onChange={(e) => setSubject(e.target.value)} className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-sm font-semibold text-gray-700">Nashriyotdan olish narxi (söm)
            <MoneyInput decimals min={0} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Nashriyotga to‘lanadi" className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-gray-700">Öquvçiga sotiş narxi (söm)
          <MoneyInput decimals min={0} value={salePrice} onChange={(e) => setSalePrice(e.target.value)} placeholder="Bölsa olish narxiga teng" className={`mt-1.5 ${inputClass}`} />
        </label>
        {(() => {
          const cost = Number(price) || 0;
          const sale = salePrice !== "" ? Number(salePrice) : cost;
          if (cost <= 0 || sale <= 0) return null;
          const profit = sale - cost;
          return (
            <p className={`rounded-lg px-3 py-2 text-sm font-semibold ${profit > 0 ? "bg-green-50 text-green-800" : profit < 0 ? "bg-red-50 text-red-700" : "bg-gray-50 text-gray-600"}`}>
              Bir nusxadan foyda: {profit.toLocaleString("ru-RU")} söm · {Math.round((profit / sale) * 100)}%
            </p>
          );
        })()}
        <FileUpload kind="document" label="Kitob fayli (PDF)" value={fileUrl} onChange={setFileUrl} />
        <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
          {saving ? "Saqlanmoqda…" : "Saqlaş"}
        </button>
    </Dialog>
  );
}
