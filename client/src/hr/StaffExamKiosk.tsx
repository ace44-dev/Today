import { useEffect, useMemo, useState, type FormEvent } from "react";
import PaperTestRunner, { type PaperRunnerSource } from "../qabul/PaperTestRunner";
import "../qabul/exam-test.css";

const API_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
type Session = { token: string; fullName: string; title: string; subject: string; durationMin: number | null; started: boolean };
type Done = { score: number; maxScore: number; needsGrading: boolean };

async function call<T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(token ? { "x-exam-token": token } : {}) };
  const response = await fetch(`${API_URL}/public/hr-exam${path}`, { ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data?.message === "string" ? data.message : Array.isArray(data?.message) ? data.message[0] : "Xatolik. Qaytadan urinib ko‘ring.");
  return data as T;
}

const field = "w-full rounded-2xl border border-gray-300 bg-white px-5 py-4 text-lg text-gray-900 outline-none transition focus:border-gray-900 focus:ring-4 focus:ring-gray-900/10";

/**
 * Xodim imtihoni, planşet yoki kompyuterda: login'siz ochiq sahifa. Xodim HR bergan kod va parol bilan kiradi,
 * «Boşlaş» bosadi va topşiradi. HR hisobi kerak emas.
 */
export default function StaffExamKiosk() {
  const [session, setSession] = useState<Session | null>(null);
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { document.title = "Xodim imtihoni — Today Ta’lim"; }, []);

  const reset = () => { setSession(null); setAttemptId(null); setDone(null); setCode(""); setPassword(""); setError(""); };

  const login = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { setSession(await call<Session>("/login", null, { method: "POST", body: JSON.stringify({ code: code.trim(), password }) })); setPassword(""); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const start = async () => {
    if (!session || busy) return;
    setBusy(true); setError("");
    try { const { attemptId: id } = await call<{ attemptId: number }>("/start", session.token, { method: "POST" }); setAttemptId(id); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const token = session?.token ?? "";
  const source = useMemo<PaperRunnerSource>(() => ({
    getPaper: () => call("/paper", token),
    submit: async (answers) => {
      const result = await call<Done>("/submit", token, { method: "POST", body: JSON.stringify({ answers }) });
      setDone({ score: result.score, maxScore: result.maxScore, needsGrading: result.needsGrading });
      return result;
    },
    upload: (questionId, audio, durationSec) => {
      const body = new FormData();
      body.append("durationSec", String(durationSec));
      body.append("file", audio, "answer");
      return call(`/speaking/${questionId}`, token, { method: "POST", body });
    },
  }), [token]);

  const shell = "fixed inset-0 z-[300] overflow-y-auto bg-gray-50";

  if (session && attemptId && done) {
    return (
      <main className={shell}>
        <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-gray-500">{session.fullName}</p>
          <h1 className="text-3xl font-semibold text-gray-900">Imtihon topşirildi</h1>
          <p className="text-lg text-gray-600">
            {done.needsGrading ? "Yozma va og‘zaki qismlaringiz tekşirilmoqda. Natijani HR e’lon qiladi." : "Natijangiz:"}
            {done.maxScore > 0 && !done.needsGrading && <> <b>{done.score} / {done.maxScore}</b></>}
          </p>
          <button type="button" onClick={reset} className="mt-3 rounded-2xl bg-gray-900 px-8 py-4 text-lg font-semibold text-white">Tamom</button>
        </div>
      </main>
    );
  }

  if (session && attemptId) {
    return (
      <main className={shell}>
        <PaperTestRunner sittingId={-attemptId} source={source} onSubmitted={() => undefined} />
      </main>
    );
  }

  if (session) {
    return (
      <main className={shell}>
        <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center gap-5 px-6 text-center">
          <p className="text-lg text-gray-500">Salom,</p>
          <h1 className="text-4xl font-semibold text-gray-900">{session.fullName}</h1>
          <div className="w-full rounded-3xl bg-white p-6 text-left shadow-sm ring-1 ring-gray-200">
            <p className="text-sm text-gray-500">{session.subject}</p>
            <p className="mt-1 text-xl font-semibold text-gray-900">{session.title}</p>
            {session.durationMin && <p className="mt-3 text-gray-600">Umumiy vaqt: <b>{session.durationMin} daqiqa</b>. Har bölim o‘z vaqti bilan, orqaga qaytib bö‘lmaydi.</p>}
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}
          <button type="button" onClick={() => void start()} disabled={busy} className="w-full rounded-2xl bg-gray-900 px-8 py-5 text-xl font-semibold text-white disabled:opacity-60">
            {busy ? "Ochilmoqda…" : session.started ? "Davom ettiriş" : "Boşlaş"}
          </button>
          <button type="button" onClick={reset} className="text-sm text-gray-500 underline">Boşqa xodim</button>
        </div>
      </main>
    );
  }

  return (
    <main className={shell}>
      <form onSubmit={(e) => void login(e)} className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-4 px-6">
        <h1 className="text-3xl font-semibold text-gray-900">Xodim imtihoni</h1>
        <p className="-mt-2 text-gray-600">HR bergan kod va parolni kiriting.</p>
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700">Imtihon kodi</span>
          <input className={`${field} uppercase tracking-widest`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XM-XXXXX" autoCapitalize="characters" autoComplete="off" autoFocus required /></label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700">Parol</span>
          <input className={field} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required /></label>
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}
        <button type="submit" disabled={busy || !code.trim() || !password} className="rounded-2xl bg-gray-900 px-6 py-4 text-lg font-semibold text-white disabled:opacity-60">{busy ? "Tekşirilmoqda…" : "Kiriş"}</button>
      </form>
    </main>
  );
}
