import { useCallback, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { getStudentAccount, resetStudentAccount, type StudentAccount } from "../services/api";
import CredentialsDialog, { type StudentCredentials } from "./CredentialsDialog";
import { secondaryButton } from "./ui";

/** O'quvchi paneli hisobi (faqat menejer): kirish kodi va yangi parol yaratish. Parol hech qachon saqlangan holda ko'rsatilmaydi. */
export default function StudentAccountCard({ studentId }: { studentId: string }) {
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<StudentCredentials | null>(null);

  const load = useCallback(() => {
    getStudentAccount(studentId).then((data) => { setAccount(data); setFailed(false); }).catch(() => setFailed(true));
  }, [studentId]);
  useEffect(() => { load(); }, [load]);

  if (failed || !account) return null;

  const reset = async () => {
    setBusy(true);
    setError("");
    try {
      setCredentials(await resetStudentAccount(studentId));
      setConfirming(false);
      load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Parol yaratib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const hasCode = Boolean(account.accessCode);
  return (
    <section aria-label="O‘quvchi paneli" className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-gray-900"><KeyRound size={17} /> O‘quvchi paneli</h3>
          {!account.available ? (
            <p className="mt-1 text-sm text-gray-500">Hisob hali ochilmagan: o‘quvchi guruhga qo‘shilib, guruhga o‘qituvchi biriktirilishi kerak.</p>
          ) : hasCode ? (
            <p className="mt-1 text-sm text-gray-600">Kirish kodi: <b className="font-mono text-base tracking-wider text-gray-900">{account.accessCode}</b> <span className="text-gray-400">· parol saqlanmaydi, faqat yangisini yaratish mumkin</span></p>
          ) : (
            <p className="mt-1 text-sm text-gray-500">Kirish kodi hali berilmagan.</p>
          )}
        </div>
        {account.available && !confirming && (
          <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>{hasCode ? "Yangi parol yaratish" : "Kod va parol yaratish"}</button>
        )}
      </div>
      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="flex-1">{hasCode ? "Eski parol ishlamay qoladi. Davom etasizmi?" : "Kod va parol yaratiladi, parol bir marta ko‘rsatiladi."}</span>
          <button type="button" className={secondaryButton} onClick={() => setConfirming(false)} disabled={busy}>Bekor</button>
          <button type="button" className="inline-flex h-10 items-center rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60" onClick={() => void reset()} disabled={busy}>{busy ? "Yaratilmoqda…" : "Yaratish"}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {credentials && <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />}
    </section>
  );
}
