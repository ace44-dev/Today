import { useId, useState } from "react";
import { FileText, ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { assetUrl, setMyAvatar, UPLOAD_LIMIT_MB, uploadFile, type UploadKind } from "../services/siteApi";
import { getAdminUser, setStoredAvatar } from "../services/auth";

type Props = {
  kind: UploadKind;
  /** Saqlangan fayl yo'li (`/uploads/...`) yoki bo'sh. */
  value: string;
  onChange: (url: string) => void;
  label: string;
  /** Rasm ko'rinishi: kvadrat yoki 4:5 (o'qituvchi) / 3:4 (kitob muqovasi). */
  aspect?: string;
};

const ACCEPT: Record<UploadKind, string> = {
  image: "image/jpeg,image/png,image/webp",
  document: "application/pdf",
  audio: "audio/mpeg,audio/mp4,audio/ogg,audio/wav,.mp3,.m4a,.ogg,.wav",
};

/** Kompyuter yoki telefondan rasm/PDF tanlash. Telefonda galereya va kamera ochiladi. */
export default function FileUpload({ kind, value, onChange, label, aspect = "aspect-[4/5]" }: Props) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function pick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > UPLOAD_LIMIT_MB[kind] * 1024 * 1024) {
      setError(`Fayl hajmi ${UPLOAD_LIMIT_MB[kind]} MB dan oshmasligi kerak.`);
      return;
    }
    setBusy(true);
    try {
      onChange((await uploadFile(kind, file)).url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Faylni yuklab bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <span className="block text-sm font-semibold text-gray-700">{label}</span>
      <div className="mt-1.5 flex items-center gap-3">
        {kind === "image" ? (
          <div className={`${aspect} w-20 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-50`}>
            {value ? <img src={assetUrl(value)} alt="" className="h-full w-full object-cover object-top" /> : <div className="grid h-full place-items-center text-gray-300"><ImagePlus size={22} /></div>}
          </div>
        ) : (
          value && (
            <a href={assetUrl(value)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-2 text-xs font-semibold text-green-700">
              <FileText size={14} /> PDF ni ochish
            </a>
          )
        )}
        <div className="flex flex-col items-start gap-2">
          <label htmlFor={inputId} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
            {busy ? <LoaderCircle size={14} className="animate-spin" /> : <ImagePlus size={14} />}
            {busy ? "Yuklanmoqda…" : value ? "Almashtirish" : kind === "image" ? "Rasm tanlash" : "PDF tanlash"}
          </label>
          <input
            id={inputId}
            type="file"
            accept={ACCEPT[kind]}
            disabled={busy}
            className="sr-only"
            onChange={(event) => {
              void pick(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {value && (
            <button type="button" onClick={() => onChange("")} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline">
              <Trash2 size={12} /> Olib tashlash
            </button>
          )}
        </div>
      </div>
      <p className="mt-1 text-xs text-gray-500">{kind === "image" ? "JPG, PNG yoki WEBP" : "PDF"}, {UPLOAD_LIMIT_MB[kind]} MB gacha.</p>
      {error && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}

/** Joriy xodimning profil rasmi: yuklanishi bilan darhol saqlanadi. */
export function MyAvatar() {
  const [value, setValue] = useState(getAdminUser()?.avatarUrl ?? "");
  const [error, setError] = useState("");
  return (
    <div>
      <FileUpload
        kind="image"
        label="Profil rasmi"
        value={value}
        aspect="aspect-square"
        onChange={(url) => {
          setError("");
          setMyAvatar(url)
            .then((result) => {
              setValue(result.avatarUrl ?? "");
              setStoredAvatar(result.avatarUrl);
            })
            .catch((cause) => setError(cause instanceof Error ? cause.message : "Rasmni saqlab bo‘lmadi."));
        }}
      />
      {error && <p role="alert" className="mt-1 text-xs font-semibold text-red-600">{error}</p>}
    </div>
  );
}
