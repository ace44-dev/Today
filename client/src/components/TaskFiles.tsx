import { useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, Paperclip, Presentation, X } from "lucide-react";

import { assetUrl } from "../services/siteApi";
import { MAX_STEP_FILES, taskFileKind, uploadTaskFile, type TaskFile, type TaskFileKind } from "../services/tasksApi";
import "./task-files.css";

/** Server cheklovlari bilan bir xil (MB). */
const LIMIT_MB: Record<TaskFileKind, number> = { image: 5, video: 150, pdf: 20, office: 20 };
const ACCEPT = "image/jpeg,image/png,image/webp,video/mp4,video/webm,application/pdf,.docx,.xlsx,.pptx";

/** Tanlangan faylning turi: brauzer bergan MIME yoki kengaytma bo'yicha. Qabul qilinmaydigan bo'lsa null. */
function kindOfFile(file: File): TaskFileKind | null {
  const ext = file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase();
  if (["image/jpeg", "image/png", "image/webp"].includes(file.type) || ["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
  if (file.type === "video/mp4" || file.type === "video/webm" || ["mp4", "webm"].includes(ext)) return "video";
  if (file.type === "application/pdf" || ext === "pdf") return "pdf";
  if (["docx", "xlsx", "pptx"].includes(ext)) return "office";
  return null;
}

function DocIcon({ url }: { url: string }) {
  const ext = url.slice(url.lastIndexOf(".") + 1).toLowerCase();
  if (ext === "xlsx") return <FileSpreadsheet size={18} />;
  if (ext === "pptx") return <Presentation size={18} />;
  return <FileText size={18} />;
}

const EXT_LABEL: Record<string, string> = { pdf: "PDF", docx: "Word", xlsx: "Excel", pptx: "PowerPoint" };

/** Bosqich fayllarini ko'rsatadi: rasm kichik ko'rinishda, video shu yerda ijro etiladi, hujjat ochiladi yoki yuklab olinadi. */
export function StepFiles({ files }: { files: TaskFile[] | undefined }) {
  if (!files?.length) return null;
  const images = files.filter((file) => taskFileKind(file.url) === "image");
  const videos = files.filter((file) => taskFileKind(file.url) === "video");
  const docs = files.filter((file) => ["pdf", "office"].includes(taskFileKind(file.url)));
  return (
    <div className="tf-view">
      {videos.map((file) => (
        <figure key={file.url} className="tf-video">
          <video src={assetUrl(file.url)} controls preload="metadata" playsInline />
          <figcaption>{file.name}</figcaption>
        </figure>
      ))}
      {images.length > 0 && (
        <ul className="tf-images" aria-label="Rasmlar">
          {images.map((file) => (
            <li key={file.url}>
              <a href={assetUrl(file.url)} target="_blank" rel="noreferrer" title={`${file.name}: kattalaştiriş`}>
                <img src={assetUrl(file.url)} alt={file.name} loading="lazy" />
              </a>
            </li>
          ))}
        </ul>
      )}
      {docs.length > 0 && (
        <ul className="tf-docs" aria-label="Hujjatlar">
          {docs.map((file) => {
            const ext = file.url.slice(file.url.lastIndexOf(".") + 1).toLowerCase();
            return (
              <li key={file.url}>
                <a href={assetUrl(file.url)} target="_blank" rel="noreferrer" download={ext === "pdf" ? undefined : file.name.toLowerCase().endsWith(`.${ext}`) ? file.name : `${file.name}.${ext}`}>
                  <span className="tf-doc-icon"><DocIcon url={file.url} /></span>
                  <span className="tf-doc-name">{file.name}<small>{EXT_LABEL[ext] ?? ext.toUpperCase()}</small></span>
                  <Download size={16} className="tf-doc-dl" aria-hidden />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Bosqichga fayl biriktirish: tanlangan fayllar darhol serverga yuklanadi, ro'yxat `onChange` orqali qaytadi. */
export function StepFilesPicker({ value, onChange, label }: { value: TaskFile[]; onChange: (next: TaskFile[]) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function pick(list: FileList | null) {
    if (!list?.length) return;
    setError("");
    const next = [...value];
    const problems: string[] = [];
    try {
      for (const file of [...list]) {
        if (next.length >= MAX_STEP_FILES) { problems.push(`Bir bosqiçga eng köpi ${MAX_STEP_FILES} ta fayl.`); break; }
        const kind = kindOfFile(file);
        if (!kind) { problems.push(`«${file.name}»: faqat rasm, MP4/WEBM video, PDF, Word, Excel yoki PowerPoint.`); continue; }
        if (file.size > LIMIT_MB[kind] * 1024 * 1024) { problems.push(`«${file.name}» ${LIMIT_MB[kind]} MB dan katta.`); continue; }
        setBusy(file.name);
        const saved = await uploadTaskFile(kind, file);
        next.push({ url: saved.url, name: file.name.replace(/\.[^.]+$/, "").slice(0, 160) });
        onChange([...next]);
      }
    } catch (cause) {
      problems.push(cause instanceof Error ? cause.message : "Faylni yuklab bölmadi.");
    } finally {
      setBusy("");
      setError(problems.join(" "));
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="tf-picker">
      {value.length > 0 && (
        <ul className="tf-chips">
          {value.map((file) => {
            const kind = taskFileKind(file.url);
            return (
              <li key={file.url}>
                {kind === "image" ? <img src={assetUrl(file.url)} alt="" /> : <span className={`tf-chip-kind is-${kind}`}>{kind === "video" ? "Video" : kind === "pdf" ? "PDF" : EXT_LABEL[file.url.slice(file.url.lastIndexOf(".") + 1)] ?? "Fayl"}</span>}
                <span className="tf-chip-name" title={file.name}>{file.name}</span>
                <button type="button" aria-label={`«${file.name}» faylini olib taşlaş`} onClick={() => onChange(value.filter((item) => item.url !== file.url))}>
                  <X size={13} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" className="tf-add" onClick={() => input.current?.click()} disabled={Boolean(busy) || value.length >= MAX_STEP_FILES} aria-label={`${label}: fayl biriktiriş`}>
        <Paperclip size={14} /> {busy ? `Yuklanmoqda: ${busy}` : value.length ? "Yana fayl" : "Rasm, video yoki fayl biriktiriş"}
      </button>
      <input ref={input} type="file" accept={ACCEPT} multiple hidden onChange={(event) => void pick(event.target.files)} />
      {error && <p className="tf-error" role="alert">{error}</p>}
    </div>
  );
}
