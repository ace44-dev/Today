import { useEffect, useRef, useState } from "react";
import { ScanFace, Trash2, Upload } from "lucide-react";
import { adminBlob } from "../services/adminApi";
import { employeeFacePhotoPath, resetEmployeeFace, uploadEmployeeFace } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { toJpeg } from "../lib/faceImage";
import { primaryButton, secondaryButton } from "./ui";

/** Xodim kartasi: davomat uchun yuz namunasi. Namunasiz xodim Telegram'da kiriş/çiqiş qila olmaydi. */
export default function FaceReferenceCard({ employeeId, hasFace, samples, source, onChanged }: { employeeId: number; hasFace: boolean; samples: number; source?: "hr" | "self" | null; onChanged: () => void }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!hasFace) { setPhoto(null); return; }
    let url: string | null = null;
    let alive = true;
    adminBlob(employeeFacePhotoPath(employeeId)).then((b) => { url = URL.createObjectURL(b); if (alive) setPhoto(url); }).catch(() => setPhoto(null));
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [employeeId, hasFace, samples]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setError("");
    try {
      const blobs = await Promise.all([...files].slice(0, 3).map(toJpeg));
      await uploadEmployeeFace(employeeId, blobs);
      onChanged();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  };
  const remove = async () => {
    if (!window.confirm("Yuz namunasini öçirasizmi? Yangi rasm yuklanmaguncha xodim davomat qila olmaydi.")) return;
    setBusy(true); setError("");
    try { await resetEmployeeFace(employeeId); onChanged(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="mb-4 rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid h-20 w-20 flex-none place-items-center overflow-hidden rounded-2xl bg-gray-100 text-gray-400">
          {photo ? <img src={photo} alt="Yuz namunasi" className="h-full w-full object-cover" /> : <ScanFace size={30} />}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-bold text-gray-900">Yuz namunasi</h3>
          {hasFace
            ? <p className="mt-1 text-sm text-gray-600">{source === "self" ? "Xodim özi Telegram’da jonli tekşiruv bilan ro‘yxatdan ötkazgan" : "HR yuklagan"}{samples ? ` · ${samples} ta rasm` : ""}. Davomatdagi selfi shu rasm bilan avtomatik soliştiriladi.</p>
            : <p className="mt-1 text-sm font-medium text-amber-700">Yuklanmagan. Xodim Telegram’da özi jonli tekşiruv bilan ro‘yxatdan ötişi mumkin yoki şu yerdan 1–3 ta rasm yuklang.</p>}
        </div>
        <div className="flex gap-2">
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => void upload(e.target.files)} />
          <button type="button" className={hasFace ? secondaryButton : primaryButton} disabled={busy} onClick={() => input.current?.click()}>
            <Upload size={16} />{busy ? "Tekşirilmoqda…" : hasFace ? "Almaştiriş" : "Rasm yuklaş"}
          </button>
          {hasFace && <button type="button" className={secondaryButton} disabled={busy} onClick={() => void remove()} aria-label="Namunani öçiriş"><Trash2 size={16} /></button>}
        </div>
      </div>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
    </div>
  );
}
