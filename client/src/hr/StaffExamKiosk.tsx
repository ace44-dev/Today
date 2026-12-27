import { useEffect, useMemo, useState, type FormEvent } from "react";
import PaperTestRunner, { type PaperRunnerSource } from "../qabul/PaperTestRunner";
import "../qabul/exam-test.css";

const API_URL = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
type ExamItem = { id: number; status: "pending" | "started"; title: string; subject: string; durationMin: number | null; startsAt?: string | null; endsAt?: string | null; place?: string | null };
type Session = { token: string; fullName: string; exams: ExamItem[] };
type Done = { score: number; maxScore: number; needsGrading: boolean };

async function call<T>(path: string, token: string | null, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}), ...(token ? { "x-exam-token": token } : {}) };
  const response = await fetch(`${API_URL}/public/hr-exam${path}`, { ...init, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data?.message === "string" ? data.message : Array.isArray(data?.message) ? data.message[0] : "Xatolik. Qaytadan urinib ko‘ring.");
  return data as T;
}

const field = "w-full rounded-2xl border border-gray-300 bg-white px-5 py-4 text-lg text-gray-900 outline-none transition focus:border-gray-900 focus:ring-4 focus:ring-gray-900/10";
const shell = "fixed inset-0 z-[300] overflow-y-auto bg-gray-50";

/**
 * Xodim imtihoni, planşet yoki kompyuterda: login'siz ochiq sahifa. Xodim o‘zining doimiy kodi va paroli bilan kiradi
 * (o‘quvchi kabineti kabi), o‘ziga tayinlangan imtihonni tanlab «Boşlaş» bosadi va topşiradi. HR hisobi kerak emas.
 */
export default function StaffExamKiosk() {
  const [session, setSession] = useState<Session | null>(null);
  const [attempt, setAttempt] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { document.title = "Xodim imtihoni — Today Ta’lim"; }, []);
  const token = session?.token ?? "";

  const leave = () => {
    if (token) void call("/logout", token, { method: "POST" }).catch(() => undefined);
    setSession(null); setAttempt(null); setDone(null); setCode(""); setPassword(""); setError("");
  };
  const backToList = async () => {
    setAttempt(null); setDone(null); setError("");
    try { const exams = await call<ExamItem[]>("/exams", token); setSession((s) => (s ? { ...s, exams } : s)); } catch { leave(); }
  };

  const login = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try { setSession(await call<Session>("/login", null, { method: "POST", body: JSON.stringify({ code: code.trim(), password }) })); setPassword(""); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const start = async (exam: ExamItem) => {
    if (busy) return;
    setBusy(true); setError("");
    try { const { attemptId } = await call<{ attemptId: number }>(`/start/${exam.id}`, token, { method: "POST" }); setAttempt(attemptId); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  const source = useMemo<PaperRunnerSource>(() => ({
    getPaper: () => call(`/paper/${attempt}`, token),
    submit: async (answers) => {
      const result = await call<Done>(`/submit/${attempt}`, token, { method: "POST", body: JSON.stringify({ answers }) });
      setDone({ score: result.score, maxScore: result.maxScore, needsGrading: result.needsGrading });
      return result;
    },
    upload: (questionId, audio, durationSec) => {
      const body = new FormData();
      body.append("durationSec", String(durationSec));
      body.append("file", audio, "answer");
      return call(`/speaking/${attempt}/${questionId}`, token, { method: "POST", body });
    },
  }), [token, attempt]);

  if (session && attempt && done) {
    return (
      <main className={shell}>
        <div className="mx-auto flex min-h-full max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-gray-500">{session.fullName}</p>
          <h1 className="text-3xl font-semibold text-gray-900">Imtihon topşirildi</h1>
          <p className="text-lg text-gray-600">
            {done.needsGrading ? "Yozma va og‘zaki qismlaringiz tekşirilmoqda. Natijani HR e’lon qiladi." : "Natijangiz:"}
            {done.maxScore > 0 && !done.needsGrading && <> <b>{done.score} / {done.maxScore}</b></>}
          </p>
          <button type="button" onClick={() => void backToList()} className="mt-3 rounded-2xl bg-gray-900 px-8 py-4 text-lg font-semibold text-white">Tamom</button>
        </div>
      </main>
    );
  }

  if (session && attempt) {
    return <main className={shell}><PaperTestRunner sittingId={-attempt} source={source} onSubmitted={() => undefined} /></main>;
  }

  if (session) {
    return (
      <main className={shell}>
        <div className="mx-auto flex min-h-full max-w-lg flex-col justify-center gap-4 px-6 py-10">
          <div className="text-center">
            <p className="text-lg text-gray-500">Salom,</p>
            <h1 className="text-4xl font-semibold text-gray-900">{session.fullName}</h1>
          </div>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}
          {session.exams.length === 0 ? (
            <p className="rounded-3xl bg-white p-6 text-center text-gray-600 shadow-sm ring-1 ring-gray-200">Sizga tayinlangan imtihon yö‘q. HR bilan bog‘laning.</p>
          ) : session.exams.map((exam) => (
            <div key={exam.id} className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-gray-200">
              <p className="text-sm text-gray-500">{exam.subject}</p>
              <p className="mt-1 text-xl font-semibold text-gray-900">{exam.title}</p>
              {exam.startsAt && exam.endsAt && <p className="mt-2 text-gray-600">Vaqti: <b>{new Date(exam.startsAt).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })} – {new Date(exam.endsAt).toLocaleTimeString("ru-RU", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" })}</b>{exam.place ? ` · ${exam.place}` : ""}</p>}
              {exam.durationMin && <p className="mt-2 text-gray-600">Umumiy vaqt: <b>{exam.durationMin} daqiqa</b>. Har bölim o‘z vaqti bilan, orqaga qaytib bö‘lmaydi.</p>}
              <button type="button" onClick={() => void start(exam)} disabled={busy} className="mt-4 w-full rounded-2xl bg-gray-900 px-8 py-4 text-lg font-semibold text-white disabled:opacity-60">
                {busy ? "Ochilmoqda…" : exam.status === "started" ? "Davom ettiriş" : "Boşlaş"}
              </button>
            </div>
          ))}
          <button type="button" onClick={leave} className="text-sm text-gray-500 underline">Chiqiş</button>
        </div>
      </main>
    );
  }

  return (
    <main className={shell}>
      <form onSubmit={(e) => void login(e)} className="mx-auto flex min-h-full max-w-md flex-col justify-center gap-4 px-6">
        <h1 className="text-3xl font-semibold text-gray-900">Xodim imtihoni</h1>
        <p className="-mt-2 text-gray-600">O‘zingizning kodingiz va parolingiz bilan kiring.</p>
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700">Kod</span>
          <input className={`${field} uppercase tracking-widest`} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XD-XXXXX" autoCapitalize="characters" autoComplete="off" autoFocus required /></label>
        <label className="block"><span className="mb-1.5 block text-sm font-medium text-gray-700">Parol</span>
          <input className={field} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" required /></label>
        {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-700">{error}</p>}
        <button type="submit" disabled={busy || !code.trim() || !password} className="rounded-2xl bg-gray-900 px-6 py-4 text-lg font-semibold text-white disabled:opacity-60">{busy ? "Tekşirilmoqda…" : "Kiriş"}</button>
      </form>
    </main>
  );
}
