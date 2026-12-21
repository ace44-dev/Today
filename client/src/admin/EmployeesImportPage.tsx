import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, FileSpreadsheet, Loader2, Sparkles, UploadCloud } from "lucide-react";
import { panelPath } from "../services/subdomains";
import {
  HR_IMPORT_FIELD_OPTIONS,
  STATUS_OPTIONS,
  commitEmployeeImport,
  previewEmployeeImport,
  type HrImportPreview,
  type HrImportResult,
  type HrImportRow,
} from "../services/hrApi";

type Filter = "all" | "ready" | "attention" | "duplicate" | "error";
const SHOWN_ROWS = 200;
const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "Hammasi" },
  { key: "ready", label: "Tayyor" },
  { key: "attention", label: "Diqqat" },
  { key: "duplicate", label: "Takror" },
  { key: "error", label: "Xato" },
];
const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map((item) => [item.value, item.label]));
const inSelection = (row: HrImportRow) => row.level !== "error" && !row.duplicate;
const normalize = (value: string) => value.trim().toLowerCase();

function statusOf(row: HrImportRow): { text: string; className: string; hint?: string } {
  if (row.level === "error") return { text: "Xato", className: "bg-red-50 text-red-700", hint: row.issues.join(", ") || "Familiya va ism kerak" };
  if (row.duplicate) return { text: "Takror", className: "bg-amber-50 text-amber-700", hint: row.duplicate };
  if (row.level === "attention") return { text: "Diqqat", className: "bg-sky-50 text-sky-700", hint: row.issues.join("; ") };
  return { text: "Tayyor", className: "bg-emerald-50 text-emerald-700" };
}

/** Excel'dan xodimlar yuklash (masalan HR Hub eksporti): AI ustunlarni moslaydi, filial nomlari qo'lda moslanadi. */
export default function EmployeesImportPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<HrImportPreview | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [filialMap, setFilialMap] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState<Filter>("all");
  const [busy, setBusy] = useState<"" | "preview" | "commit">("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<HrImportResult | null>(null);

  const apply = (data: HrImportPreview) => {
    setPreview(data);
    setColumns(data.mapping.map((column) => column.field));
    setFilialMap(Object.fromEntries(data.filials.source.map((item) => [normalize(item.source), item.filialId ? String(item.filialId) : ""])));
    setSelected(new Set(data.rows.filter(inSelection).map((row) => row.row)));
    setFilter("all");
  };

  const run = async (nextFile: File, mapping?: string[]) => {
    setBusy("preview");
    setError("");
    setResult(null);
    try {
      apply(await previewEmployeeImport(nextFile, mapping));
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
    const matches = (row: HrImportRow) => {
      if (filter === "ready") return row.level === "ready" && !row.duplicate;
      if (filter === "attention") return row.level === "attention" && !row.duplicate;
      if (filter === "duplicate") return Boolean(row.duplicate);
      if (filter === "error") return row.level === "error";
      return true;
    };
    return preview.rows.filter(matches);
  }, [preview, filter]);

  const mappingChanged = preview ? columns.some((field, index) => field !== preview.mapping[index].field) : false;
  const unmatchedFilials = preview ? preview.filials.source.filter((item) => !filialMap[normalize(item.source)]).length : 0;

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
      const rows = preview.rows
        .filter((row) => selected.has(row.row) && row.level !== "error")
        .map((row) => {
          const chosen = row.fields.filial ? filialMap[normalize(row.fields.filial)] : "";
          return { ...row.fields, filialId: chosen ? Number(chosen) : null };
        });
      setResult(await commitEmployeeImport(rows));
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
          <h2>Excel’dan xodimlar yuklaş</h2>
          <p>Faylni taşlang, AI ustunlarni özi moslaydi. Saqlaşdan oldin hammasini köra olasiz.</p>
        </div>
        <Link to={panelPath("/admin/hr/employees")} className="ml-auto inline-flex h-10 items-center gap-2 rounded-[10px] border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 hover:border-green-500 hover:bg-green-50">
          <ArrowLeft size={16} /> Xodimlar
        </Link>
      </div>

      {error && <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {result && (
        <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
          <p className="flex items-center gap-2 text-lg font-bold text-emerald-800"><CheckCircle2 size={22} /> {result.created} ta xodim qöşildi</p>
          {result.skipped.length > 0 && (
            <div className="mt-3 text-sm text-emerald-900">
              <p className="font-semibold">{result.skipped.length} ta qator ötkazib yuborildi:</p>
              <ul className="mt-1 max-h-40 list-disc overflow-auto pl-5">
                {result.skipped.slice(0, 50).map((item) => <li key={item.index}>{item.name || `${item.index + 1}-qator`}: {item.reason}</li>)}
              </ul>
            </div>
          )}
          <div className="mt-4 flex gap-2">
            <Link to={panelPath("/admin/hr/employees")} className="inline-flex h-10 items-center rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700">Röyxatga öt</Link>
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
          <p className="text-base font-semibold text-gray-900">{busy === "preview" ? "AI ustunlarni moslamoqda…" : "Excel (.xlsx) yoki CSV faylni şu yerga taşlang"}</p>
          <p className="max-w-md text-sm text-gray-500">Birinçi qator — sarlavha. Bir martada 1000 tagaça qator. HR Hub’dan «Export» qilingan faylni ham yuklaş mumkin.</p>
          <button type="button" disabled={busy === "preview"} onClick={() => inputRef.current?.click()} className="mt-2 inline-flex h-10 items-center rounded-[10px] bg-green-600 px-5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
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
            <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">Diqqat {preview.summary.attention}</span>
            <span className="rounded-full bg-amber-50 px-3 py-1 text-amber-700">Takror {preview.summary.duplicates}</span>
            <span className="rounded-full bg-red-50 px-3 py-1 text-red-700">Xato {preview.summary.errors}</span>
            {preview.ai.mapping
              ? <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-violet-700"><Sparkles size={14} /> AI moslagan</span>
              : <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-600">Ustunlar sarlavha böyiça moslandi</span>}
          </div>

          <section className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-bold text-gray-900">Ustunlar moslaşi</h3>
              <p className="text-xs text-gray-500">Notöğri bölsa, özgartirib qayta tekşiring.</p>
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
                    {HR_IMPORT_FIELD_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
          </section>

          {preview.filials.source.length > 0 && !mappingChanged && (
            <section className="mb-5 rounded-2xl border border-gray-200 bg-white p-4">
              <h3 className="text-sm font-bold text-gray-900">Filiallarni moslaş</h3>
              <p className="mb-3 text-xs text-gray-500">Fayldagi filial nomi bizdagi qaysi filialga töğri keladi. «Markaz» — filialsiz xodim.</p>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {preview.filials.source.map((item) => (
                  <label key={item.source} className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
                    <span className="block truncate font-semibold text-gray-900">{item.source} <span className="font-normal text-gray-400">· {item.count} ta</span></span>
                    <select
                      value={filialMap[normalize(item.source)] ?? ""}
                      onChange={(event) => setFilialMap((current) => ({ ...current, [normalize(item.source)]: event.target.value }))}
                      className="mt-2 h-9 w-full rounded-lg border border-gray-200 bg-white px-2 text-sm"
                    >
                      <option value="">Markaz (filialsiz)</option>
                      {preview.filials.ours.map((filial) => <option key={filial.id} value={filial.id}>{filial.name}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              {unmatchedFilials > 0 && <p className="mt-3 text-xs text-amber-700">{unmatchedFilials} ta nom «Markaz» sifatida saqlanadi.</p>}
            </section>
          )}

          <section className="rounded-2xl border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3">
              {FILTERS.map((item) => (
                <button key={item.key} type="button" onClick={() => setFilter(item.key)} className={`h-8 rounded-full px-3 text-sm font-semibold transition ${filter === item.key ? "bg-green-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
                  {item.label}
                </button>
              ))}
              <span className="ml-auto text-sm text-gray-500">{visible.length > SHOWN_ROWS ? `Birinçi ${SHOWN_ROWS} ta körsatilmoqda` : `${visible.length} ta qator`}</span>
            </div>
            <div className="max-h-[560px] overflow-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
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
                    <th className="p-3">#</th><th className="p-3">F.I.O</th><th className="p-3">Bölim / lavozim</th><th className="p-3">Telefon</th>
                    <th className="p-3">Tuğilgan</th><th className="p-3">Iş haqi</th><th className="p-3">Holat</th><th className="p-3">Tekşiruv</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.slice(0, SHOWN_ROWS).map((item) => {
                    const status = statusOf(item);
                    const fields = item.fields;
                    return (
                      <tr key={item.row} className="border-t border-gray-100 align-top">
                        <td className="p-3"><input type="checkbox" disabled={item.level === "error"} checked={selected.has(item.row)} onChange={() => toggle(item.row)} aria-label={`${item.row}-qator`} /></td>
                        <td className="p-3 text-gray-400">{item.row}</td>
                        <td className="p-3 font-semibold text-gray-900">{`${fields.last_name} ${fields.first_name} ${fields.middle_name ?? ""}`.trim() || "—"}</td>
                        <td className="p-3">{[fields.department, fields.position].filter(Boolean).join(" · ") || "—"}</td>
                        <td className="whitespace-nowrap p-3">{fields.phone ?? "—"}</td>
                        <td className="whitespace-nowrap p-3">{fields.birth_date ?? "—"}</td>
                        <td className="whitespace-nowrap p-3">{fields.pay_amount ? new Intl.NumberFormat("uz-UZ").format(fields.pay_amount) : "—"}</td>
                        <td className="p-3">{STATUS_LABEL[fields.status]}</td>
                        <td className="p-3">
                          <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>{status.text}</span>
                          {status.hint && <span className="mt-1 block text-xs text-gray-500">{status.hint}</span>}
                          {item.userName && <span className="mt-1 block text-xs text-violet-700">Tizim hisobiga boğlanadi: {item.userName}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="sticky bottom-0 mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white/95 p-3 shadow-lg backdrop-blur">
            <span className="text-sm text-gray-700"><b>{selected.size}</b> ta xodim tanlandi</span>
            <button type="button" onClick={() => { setPreview(null); setFile(null); }} className="ml-auto inline-flex h-10 items-center rounded-[10px] border border-gray-200 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50">Bekor qilış</button>
            <button type="button" disabled={selected.size === 0 || busy !== "" || mappingChanged} onClick={() => void save()} className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-green-600 px-5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50">
              {busy === "commit" && <Loader2 size={16} className="animate-spin" />} Saqlaş
            </button>
          </div>
        </>
      )}
    </div>
  );
}
