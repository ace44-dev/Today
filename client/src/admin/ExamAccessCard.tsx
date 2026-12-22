import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, RefreshCw } from "lucide-react";
import { getEmployeeExamAccess, resetEmployeeExamAccess, type ExamAccess } from "../services/hrApi";
import { kioskUrl } from "./kioskUrl";
import { ErrorNote } from "./studentUi";
import { secondaryButton } from "./ui";

/** Xodimning doimiy imtihon kirish kodi va paroli. Bir marta beriladi; xodim har imtihonga shu bilan kiradi. */
export default function ExamAccessCard({ employeeId }: { employeeId: number }) {
  const [access, setAccess] = useState<ExamAccess | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const load = useCallback(() => getEmployeeExamAccess(employeeId).then((a) => { setAccess(a); setError(""); }).catch((err: Error) => setError(err.message)), [employeeId]);
  useEffect(() => { void load(); }, [load]);

  const reset = async () => {
    if (!window.confirm("Parol yangilansinmi? Eski parol ishlamay qoladi.")) return;
    try { setAccess(await resetEmployeeExamAccess(employeeId)); setError(""); } catch (err) { setError((err as Error).message); }
  };
  const copy = () => { void navigator.clipboard?.writeText(kioskUrl()).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }); };

  return (
    <section className="mb-4 rounded-2xl border border-gray-200 bg-white p-4">
      <h3 className="mb-2 flex items-center gap-2 text-base font-semibold text-gray-900"><KeyRound size={16} />Imtihonga kirish</h3>
      <ErrorNote message={error} />
      {access && (
        <div className="flex flex-wrap items-end gap-6">
          <div><p className="text-xs text-gray-500">Kod</p><p className="select-all font-mono text-2xl font-semibold tracking-widest text-gray-900">{access.code}</p></div>
          <div><p className="text-xs text-gray-500">Parol</p><p className="select-all font-mono text-2xl font-semibold tracking-widest text-gray-900">{access.password}</p></div>
          <button type="button" className={secondaryButton} onClick={() => void reset()}><RefreshCw size={14} />Parolni yangilaş</button>
        </div>
      )}
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-gray-600">
        Xodim planşet yoki kompyuterda <b className="break-all">{kioskUrl()}</b> sahifasiga shu kod va parol bilan kiradi, o‘ziga tayinlangan imtihonni tanlab «Boşlaş» bosadi.
        <button type="button" className={secondaryButton} onClick={copy}><Copy size={14} />{copied ? "Nusxalandi" : "Havolani nusxalash"}</button>
      </p>
    </section>
  );
}
