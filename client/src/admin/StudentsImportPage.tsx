import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeft, CheckCircle2, FileSpreadsheet, Loader2, Sparkles, UploadCloud } from "lucide-react";
import { getActiveFilial } from "../services/filialStore";
import { panelPath } from "../services/subdomains";
import {
  IMPORT_FIELD_OPTIONS,
  commitStudentImport,
  previewStudentImport,
  type ImportCommitResult,
  type ImportPreview,
  type ImportPreviewRow,
} from "../services/studentImportApi";

type Filter = "all" | "ready" | "incomplete" | "duplicate" | "error";
const SHOWN_ROWS = 200;

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Hammasi" },
  { key: "ready", label: "Tayyor" },
  { key: "incomplete", label: "Chala" },
  { key: "duplicate", label: "Takror" },
  { key: "error", label: "Xato" },
];

const inSelection = (row: ImportPreviewRow) => row.level !== "error" && !row.duplicate;

function statusOf(row: ImportPreviewRow): { text: string; className: string; hint?: string } {
  if (row.level === "error") return { text: "Xato", className: "bg-red-50 text-red-700", hint: row.issues.join(", ") };
  if (row.duplicate) return { text: "Takror", className: "bg-amber-50 text-amber-700", hint: row.duplicate };
  if (row.level === "incomplete") return { text: "Chala", className: "bg-sky-50 text-sky-700", hint: `Yetişmaydi: ${row.missing.join(", ")}` };
  return { text: "Tayyor", className: "bg-emerald-50 text-emerald-700" };
}

export default function StudentsImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<"" | "preview" | "commit">("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportCommitResult | null>(null);
  const filialChosen = Boolean(getActiveFilial()) && getActiveFilial() !== "all";

  const apply = (data: ImportPreview) => {
    setPreview(data);
    setColumns(data.mapping.map((column) => column.field));
    setSelected(new Set(data.rows.filter(inSelection).map((row) => row.row)));
    setFilter("all");
  };

  const run = async (nextFile: File, mapping?: string[]) => {
    setBusy("preview");
    setError("");
    setResult(null);
    try {
      apply(await previewStudentImport(nextFile, mapping));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Faylni tekşirib bölmadi.");
    } finally {
      setBusy("");
    }
  };

  const pickFile = (next: File | undefined) => {
    if (!next) return;
    setFile(next);
    setPreview(null);
    void run(next);
  };

  const visible = useMemo(() => {
    if (!preview) return [];
    const matches = (row: ImportPreviewRow) => {
      if (filter === "ready") return row.level === "ready" && !row.duplicate;
      if (filter === "incomplete") return row.level === "incomplete" && !row.duplicate;
      if (filter === "duplicate") return Boolean(row.duplicate);
      if (filter === "error") return row.level === "error";
      return true;
    };
    return preview.rows.filter(matches);
  }, [preview, filter]);

  const mappingChanged = preview ? columns.some((field, index) => field !== preview.mapping[index].field) : false;

  const toggle = (row: number) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(row)) next.delete(row);
    else next.add(row);
    return next;
  });

  const save = async () => {
    if (!preview) return;
    setBusy("commit");
    setError("");
    try {
      const rows = preview.rows.filter((row) => selected.has(row.row) && row.level !== "error").map((row) => row.fields);
      setResult(await commitStudentImport(rows));
      setPreview(null);
      setFile(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bölmadi.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><FileSpreadsheet size={24} /></span>
        <div>
          <h2>Excel’dan öquvçilar yuklaş</h2>
          <p>Faylni tashlang, AI ustunlarni özi moslaydi. Saqlashdan oldin hammasini köra olasiz.</p>
        </div>
        <Link to={panelPath("/admin/students")} className="ml-auto inline-flex h-10 items-center gap-2 rounded-[10px] border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 hover:border-green-500 hover:bg-green-50">
          <ArrowLeft size={16} /> Öquvçilar
        </Link>
      </div>

      {!filialChosen && (
        <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>Yuqoridagi filial tanlagichdan bitta filialni tanlang: öquvçilar şu filialga qöşiladi.</span>
        </div>
      )}
      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {result && (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="flex items-center gap-2 text-lg font-bold text-emerald-800"><CheckCircle2 size={22} /> {result.created} ta öquvçi qöşildi</p>
          {result.skipped.length > 0 && (
            <div className="mt-3 text-sm text-emerald-900">
              <p className="font-semibold">{result.skipped.length} ta qator ötkazib yuborildi:</p>
              <ul className="mt-1 max-h-40 list-disc overflow-auto pl-5">
                {result.skipped.slice(0, 50).map((item) => <li key={item.index}>{item.name || `${item.index + 1}-qator`}: {item.reason}</li>)}
              </ul>
            </div>
          )}
          <div className="mt-4 flex gap-2">
            <Link to={panelPath("/admin/students")} className="inline-flex h-10 items-center rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700">Röyxatga öt</Link>
            <button type="button" onClick={() => { setResult(null); inputRef.current?.click(); }} className="inline-flex h-10 items-center rounded-[10px] border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50">Yana fayl yuklaş</button>
          </div>
        </div>
      )}

      {!preview && !result && (
        <div
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => { event.preventDefault(); pickFile(event.dataTransfer.files[0]); }}
          className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-gray-300 bg-white px-6 py-14 text-center"
        >
          {busy === "preview" ? <Loader2 size={36} className="animate-spin text-green-600" /> : <UploadCloud size={36} className="text-green-600" />}
          <p className="text-base font-semibold text-gray-900">{busy === "preview" ? "AI ustunlarni moslamoqda…" : "Excel (.xlsx) yoki CSV faylni şu yerga tashlang"}</p>
          <p className="max-w-md text-sm text-gray-500">Birinchi qator — sarlavha. Bir martada 1000 tagacha qator. Ustun nomlari qanday bölsa ham (Latin yoki Kirill) AI moslaydi.</p>
          <button type="button" disabled={busy === "preview" || !filialChosen} onClick={() => inputRef.current?.click()} className="mt-2 inline-flex h-10 items-center rounded-[10px] bg-green-600 px-5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50">
            Fayl tanlaş
          </button>
        </div>
      )}
      <input ref={inputRef} type="file" accept=".xlsx,.csv" className="hidden" onChange={(event) => { pickFile(event.target.files?.[0]); event.target.value = ""; }} />

      {preview && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-700">{file?.name}</span>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-700">Jami {preview.summary.total}</span>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">Tayyor {preview.summary.ready}</span>
            <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">Chala {preview.summary.incomplete}</span>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">Takror {preview.summary.duplicates}</span>
            <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">Xato {preview.summary.errors}</span>
            {(preview.ai.mapping || preview.ai.values) && <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-violet-700"><Sparkles size={14} /> AI moslagan</span>}
            {!preview.ai.mapping && <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-600">Ustunlar sarlavha bo‘yicha moslandi</span>}
          </div>

          <section className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-bold text-gray-900">Ustunlar moslashi</h3>
              <p className="text-xs text-gray-500">Noto‘g‘ri bölsa, özgartirib qayta tekşiring.</p>
              {mappingChanged && file && (
                <button type="button" disabled={busy !== ""} onClick={() => void run(file, columns)} className="ml-auto inline-flex h-9 items-center rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
                  {busy === "preview" ? <Loader2 size={16} className="mr-2 animate-spin" /> : null} Qayta tekşiriş
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {preview.mapping.map((column, index) => (
                <label key={column.column} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
                  <span className="block truncate font-semibold text-gray-900">{column.header}</span>
                  <span className="mb-2 block truncate text-xs text-gray-500">{column.sample.filter(Boolean).join(" · ") || "böş"}</span>
                  <select
                    value={columns[index] ?? ""}
                    onChange={(event) => setColumns((current) => current.map((value, i) => (i === index ? event.target.value : value)))}
                    className="h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-sm"
                  >
                    {IMPORT_FIELD_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3">
              {FILTERS.map((item) => (
                <button key={item.key} type="button" onClick={() => setFilter(item.key)} className={`h-8 rounded-full px-3 text-sm font-semibold transition ${filter === item.key ? "bg-green-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
                  {item.label}
                </button>
              ))}
              <span className="ml-auto text-sm text-gray-500">{visible.length > SHOWN_ROWS ? `Birinchi ${SHOWN_ROWS} ta körsatilmoqda` : `${visible.length} ta qator`}</span>
            </div>
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead className="sticky top-0 bg-gray-50 text-xs text-gray-500">
                  <tr>
                    <th className="w-10 p-3">
                      <input
                        type="checkbox"
                        aria-label="Hammasini tanlaş"
                        checked={preview.rows.filter(inSelection).length > 0 && preview.rows.filter(inSelection).every((row) => selected.has(row.row))}
                        onChange={(event) => setSelected(event.target.checked ? new Set(preview.rows.filter(inSelection).map((row) => row.row)) : new Set())}
                      />
                    </th>
                    <th className="p-3">#</th><th className="p-3">Ism-familiya</th><th className="p-3">Telefon</th><th className="p-3">Tuğilgan</th>
                    <th className="p-3">Tuman</th><th className="p-3">Sinf</th><th className="p-3">Kurs</th><th className="p-3">Holat</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.slice(0, SHOWN_ROWS).map((item) => {
                    const status = statusOf(item);
                    return (
                      <tr key={item.row} className="border-t border-gray-100 align-top">
                        <td className="p-3"><input type="checkbox" disabled={item.level === "error"} checked={selected.has(item.row)} onChange={() => toggle(item.row)} aria-label={`${item.row}-qator`} /></td>
                        <td className="p-3 text-gray-400">{item.row}</td>
                        <td className="p-3 font-semibold text-gray-900">{item.fields.full_name || "—"}</td>
                        <td className="p-3 whitespace-nowrap">{item.fields.phone1 ?? "—"}</td>
                        <td className="p-3 whitespace-nowrap">{item.fields.birth_date ?? "—"}</td>
                        <td className="p-3">{item.fields.district ?? "—"}</td>
                        <td className="p-3 whitespace-nowrap">{item.fields.grade ?? "—"}</td>
                        <td className="p-3">{item.fields.courses?.join(", ") || "—"}</td>
                        <td className="p-3">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.text}</span>
                          {status.hint && <span className="mt-1 block text-xs text-gray-500">{status.hint}</span>}
                          {item.issues.length > 0 && item.level !== "error" && <span className="mt-1 block text-xs text-amber-700">{item.issues.join("; ")}</span>}
                          {item.samePhone && <span className="mt-1 block text-xs text-gray-500">{item.samePhone}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur">
            <span className="text-sm text-gray-700"><b>{selected.size}</b> ta öquvçi tanlandi</span>
            <span className="text-xs text-gray-500">Chala anketalar ham saqlanadi, keyin töldirib bölinadi.</span>
            <button type="button" onClick={() => { setPreview(null); setFile(null); }} className="ml-auto inline-flex h-10 items-center rounded-[10px] border border-gray-200 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50">Bekor qilış</button>
            <button type="button" disabled={selected.size === 0 || busy !== "" || mappingChanged} onClick={() => void save()} className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-green-600 px-5 text-sm font-semibold text-white transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50">
              {busy === "commit" && <Loader2 size={16} className="animate-spin" />} Saqlaş
            </button>
          </div>
        </>
      )}
    </div>
  );
}
