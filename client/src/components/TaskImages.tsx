import { useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";

import { assetUrl, UPLOAD_LIMIT_MB, uploadFile } from "../services/siteApi";
import "./task-images.css";

/** Server bilan bir xil: vazifaga eng ko'pi 6 ta rasm. */
export const MAX_TASK_IMAGES = 6;

/** Vazifadagi rasmlarni ko'rsatadi; rasm bosilsa to'liq o'lchamda yangi oynada ochiladi. */
export function TaskImageGallery({ images }: { images: string[] | undefined }) {
  if (!images?.length) return null;
  return (
    <ul className="ti-grid" aria-label="Vazifa rasmlari">
      {images.map((url, index) => (
        <li key={url}>
          <a href={assetUrl(url)} target="_blank" rel="noreferrer" title="Rasmni kattalashtirish">
            <img src={assetUrl(url)} alt={`Vazifa rasmi ${index + 1}`} loading="lazy" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Rasm biriktirish: tanlangan fayllar darhol serverga yuklanadi (JPG, PNG, WEBP), ro'yxat `onChange` orqali qaytadi. */
export function TaskImagePicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const limit = UPLOAD_LIMIT_MB.image;

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    const room = MAX_TASK_IMAGES - value.length;
    if (room <= 0) return setError(`Eng ko‘pi bilan ${MAX_TASK_IMAGES} ta rasm biriktirish mumkin.`);
    setBusy(true);
    setError("");
    const next = [...value];
    try {
      for (const file of [...files].slice(0, room)) {
        if (file.size > limit * 1024 * 1024) { setError(`«${file.name}» ${limit} MB dan katta.`); continue; }
        next.push((await uploadFile("image", file)).url);
        onChange([...next]);
      }
      if (files.length > room) setError(`Faqat ${room} ta rasm qo‘shildi: eng ko‘pi ${MAX_TASK_IMAGES} ta.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Rasmni yuklab bo‘lmadi.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="ti-picker">
      <div className="ti-picker-head">
        <span>Rasmlar <small>({value.length}/{MAX_TASK_IMAGES}, JPG/PNG/WEBP, {limit} MB gacha)</small></span>
        <button type="button" className="ti-add" onClick={() => input.current?.click()} disabled={busy || value.length >= MAX_TASK_IMAGES}>
          <ImagePlus size={15} /> {busy ? "Yuklanmoqda…" : "Rasm qo‘shish"}
        </button>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(event) => void pick(event.target.files)} />
      </div>
      {error && <p className="ti-error" role="alert">{error}</p>}
      {value.length > 0 && (
        <ul className="ti-grid">
          {value.map((url, index) => (
            <li key={url}>
              <img src={assetUrl(url)} alt={`Rasm ${index + 1}`} />
              <button type="button" className="ti-remove" aria-label={`${index + 1}-rasmni olib tashlash`} onClick={() => onChange(value.filter((item) => item !== url))}>
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
