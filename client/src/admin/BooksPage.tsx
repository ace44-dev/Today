import { useState, type FormEvent } from "react";
import { BookMarked, Pencil, Plus, RefreshCw, X } from "lucide-react";
import { createBook, getBooksPage, updateBook, type Book } from "../services/booksApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import FileUpload from "./FileUpload";
import { assetUrl } from "../services/siteApi";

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
      setActionError(cause instanceof Error ? cause.message : "Kitobni yangilab bo‘lmadi.");
    }
  }

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><BookMarked size={24} /></span>
        <div>
          <h2>Kitoblar</h2>
          <p>Tipografiyaga buyurtma berish mumkin bo‘lgan kitoblar katalogi.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilash
          </button>
          <button type="button" onClick={() => setEditing("new")} className="inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700">
            <Plus size={16} /> Yangi kitob
          </button>
        </div>
      </div>

      <ErrorNote message={error} />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Nomi, fan yoki sinf" label="Kitoblarni qidirish" />
        <FilterSelect label="Holati" value={active} onChange={setActive} options={[{ value: "true", label: "Faol" }, { value: "false", label: "Arxivda" }]} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && books.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : books.length === 0 ? (
          <div className="p-10 text-center">
            <BookMarked className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{hasFilters ? "Hech narsa topilmadi" : "Kitoblar hozircha yo‘q"}</h3>
            <p className="mt-2 text-sm text-gray-500">{hasFilters ? "Filtr yoki qidiruvni o‘zgartirib ko‘ring." : "Buyurtma berish uchun avval kitobni katalogga qo‘shing."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">Kitob</th><th className="px-5 py-4">Fan</th><th className="px-5 py-4">Sinf</th><th className="px-5 py-4">Turkum</th><th className="px-5 py-4">Narxi</th><th className="px-5 py-4">Betlar</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {books.map((book) => (
                  <tr key={book.id} className={book.isActive ? "" : "opacity-60"}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        {book.coverImage ? (
                          <img src={assetUrl(book.coverImage)} alt="" loading="lazy" className="h-14 w-10 shrink-0 rounded-md border border-gray-200 object-cover" />
                        ) : (
                          <span className="grid h-14 w-10 shrink-0 place-items-center rounded-md bg-gray-100 text-gray-300"><BookMarked size={16} /></span>
                        )}
                        <div>
                          <strong className="block text-gray-900">{book.title}</strong>
                          {book.description && <span className="mt-1 block max-w-sm text-xs text-gray-500">{book.description}</span>}
                          {book.fileUrl && <a href={assetUrl(book.fileUrl)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-xs font-semibold text-green-700 hover:underline">PDF</a>}
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-gray-700">{book.subject || "—"}</td>
                    <td className="px-5 py-4 text-gray-700">{book.grade || "—"}</td>
                    <td className="px-5 py-4 text-gray-700">{book.category || "—"}</td>
                    <td className="whitespace-nowrap px-5 py-4 text-gray-700">{book.price === null ? "—" : `${new Intl.NumberFormat("uz-UZ").format(book.price)} so‘m`}</td>
                    <td className="px-5 py-4 text-gray-700">{book.pages ?? "—"}</td>
                    <td className="px-5 py-4">
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${book.isActive ? "bg-green-50 text-green-700" : "bg-gray-100 text-gray-600"}`}>{book.isActive ? "Faol" : "Arxivda"}</span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setEditing(book)} aria-label={`${book.title} ni tahrirlash`} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-green-50"><Pencil size={13} /> Tahrirlash</button>
                        <button type="button" onClick={() => void toggleActive(book)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">{book.isActive ? "Arxivlash" : "Faollashtirish"}</button>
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
  const [grade, setGrade] = useState(book?.grade ?? "");
  const [pages, setPages] = useState(book?.pages ? String(book.pages) : "");
  const [price, setPrice] = useState(book?.price != null ? String(book.price) : "");
  const [category, setCategory] = useState(book?.category ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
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
      grade: grade.trim(),
      description: description.trim(),
      category: category.trim(),
      // Nashriyot kiritgan data URL muqovaga tegmaymiz: faqat yuklangan fayl o'zgarganda yuboriladi.
      ...(coverImage || book?.coverImage?.startsWith("/uploads/") ? { coverImage } : {}),
      fileUrl,
      ...(pages ? { pages: Number(pages) } : {}),
      ...(price !== "" ? { price: Number(price) } : {}),
    };
    try {
      if (book) await updateBook(book.id, input);
      else await createBook(input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Kitobni saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={book ? "Kitobni tahrirlash" : "Yangi kitob"} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">{book ? "Kitobni tahrirlash" : "Yangi kitob"}</h3>
          <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
        </div>
        <ErrorNote message={error} />
        <FileUpload kind="image" label="Muqova rasmi" value={coverImage} onChange={setCoverImage} aspect="aspect-[3/4]" />
        <label className="block text-sm font-semibold text-gray-700">Nomi
          <input required minLength={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-semibold text-gray-700">Fan
            <input maxLength={100} value={subject} onChange={(e) => setSubject(e.target.value)} className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-sm font-semibold text-gray-700">Sinf / daraja
            <input maxLength={80} value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="7-sinf" className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <label className="block text-sm font-semibold text-gray-700">Betlar soni
            <input type="number" min={1} max={5000} value={pages} onChange={(e) => setPages(e.target.value)} className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-sm font-semibold text-gray-700">Narxi (so‘m)
            <input type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Katalog narxi" className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-sm font-semibold text-gray-700">Turkum
            <input maxLength={60} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Darslik" className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <label className="block text-sm font-semibold text-gray-700">Izoh
          <textarea rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} className={`mt-1.5 ${inputClass}`} />
        </label>
        <FileUpload kind="document" label="Kitob fayli (PDF)" value={fileUrl} onChange={setFileUrl} />
        <button type="submit" disabled={saving} className="w-full rounded-xl bg-green-600 px-4 py-3 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
          {saving ? "Saqlanmoqda…" : "Saqlash"}
        </button>
      </form>
    </div>
  );
}
