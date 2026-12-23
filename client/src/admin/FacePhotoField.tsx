import { useEffect, useMemo } from "react";
import { ScanFace, X } from "lucide-react";

/** Xodim qo'shishda yuz rasmi (davomat uchun namuna, ixtiyoriy). Saqlangandan keyin kartaga yuklanadi. */
export default function FacePhotoField({ file, onChange }: { file: File | null; onChange: (file: File | null) => void }) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-gray-300 p-3">
      <div className="grid h-14 w-14 flex-none place-items-center overflow-hidden rounded-xl bg-gray-100 text-gray-400">
        {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <ScanFace size={24} />}
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-gray-800">Yuz rasmi (davomat uçun)</p>
        <p className="text-gray-500">{file ? file.name : "Yuzi aniq körinadigan rasm. Rasmsiz xodim davomat qila olmaydi."}</p>
      </div>
      {file
        ? <button type="button" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Rasmni olib taşlaş" onClick={() => onChange(null)}><X size={16} /></button>
        : <label className="cursor-pointer rounded-lg border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Tanlaş
            <input type="file" accept="image/*" hidden onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
          </label>}
    </div>
  );
}
