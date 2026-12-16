import { useCallback, useEffect, useState } from "react";
import { Copy, Eye, EyeOff, KeyRound } from "lucide-react";
import { copyText } from "../lib/copyText";
import { getStudentAccount, resetStudentAccount, type StudentAccount } from "../services/api";
import CredentialsDialog, { type StudentCredentials } from "./CredentialsDialog";
import { secondaryButton } from "./ui";

/** O'quvchi paneli hisobi (faqat menejer): kirish kodi, parol (shifrlab saqlangan bo'lsa ko'rinadi) va yangi parol yaratish. */
export default function StudentAccountCard({ studentId }: { studentId: string }) {
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState<StudentCredentials | null>(null);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);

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
      setError(cause instanceof Error ? cause.message : "Parol yaratib bölmadi.");
    } finally {
      setBusy(false);
    }
  };

  const hasCode = Boolean(account.accessCode);
  return (
    <section aria-label="Öquvçi paneli" className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-gray-900"><KeyRound size={17} /> Öquvçi paneli</h3>
          {!account.available ? (
            <p className="mt-1 text-sm text-gray-500">Hisob hali oçilmagan: öquvçi guruhga qöşilib, guruhga öqituvçi biriktirilişi kerak.</p>
          ) : hasCode ? (
            <p className="mt-1 text-sm text-gray-600">Login: <b className="font-mono text-base tracking-wider text-gray-900">{account.accessCode}</b></p>
          ) : (
            <p className="mt-1 text-sm text-gray-500">Kiriş kodi hali berilmagan.</p>
          )}
          {account.available && hasCode && (
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-gray-600">
              Parol:
              {account.password ? (
                <>
                  <b className="font-mono text-base tracking-wider text-gray-900">{shown ? account.password : "••••••••••"}</b>
                  <button type="button" aria-label={shown ? "Parolni yashirish" : "Parolni ko‘rsatish"} onClick={() => setShown((value) => !value)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100">
                    {shown ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                  <button
                    type="button"
                    aria-label="Parolni nusxalash"
                    onClick={() => { void copyText(account.password ?? "").then((ok) => { setCopied(ok); window.setTimeout(() => setCopied(false), 2000); }); }}
                    className="inline-flex items-center gap-1 rounded-lg p-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-100"
                  >
                    <Copy size={15} /> {copied ? "Nusxalandi" : "Nusxa"}
                  </button>
                </>
              ) : (
                <span className="text-gray-500">{account.hasPassword ? "ko‘rsatib bo‘lmaydi (eski yoki o‘quvchi o‘zi almashtirgan). Yangi parol yarating." : "berilmagan"}</span>
              )}
            </p>
          )}
        </div>
        {account.available && !confirming && (
          <button type="button" className={secondaryButton} onClick={() => setConfirming(true)}>{hasCode ? "Yangi parol yaratiş" : "Kod va parol yaratiş"}</button>
        )}
      </div>
      {confirming && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span className="flex-1">{hasCode ? "Eski parol işlamay qoladi. Davom etasizmi?" : "Kod va parol yaratiladi, parol bir marta körsatiladi."}</span>
          <button type="button" className={secondaryButton} onClick={() => setConfirming(false)} disabled={busy}>Bekor</button>
          <button type="button" className="inline-flex h-10 items-center rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60" onClick={() => void reset()} disabled={busy}>{busy ? "Yaratilmoqda…" : "Yaratiş"}</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {credentials && <CredentialsDialog credentials={credentials} onClose={() => setCredentials(null)} />}
    </section>
  );
}
