import { useEffect, useMemo, useState } from "react";
import { LogIn } from "lucide-react";
import { getImpersonationTargets, startImpersonation, type ImpersonationTarget } from "../lib/impersonation";
import type { StaffUser } from "../services/api";
import { roleLabel } from "./staffRoles";
import { ErrorNote } from "./studentUi";
import { Dialog, inputClass } from "./ui";
import { hasText } from "../lib/alphabetFold";

/** Yoshulli parolsiz istalgan xodim paneliga kiradi (rol va filial bo'yicha guruhlangan ro'yxat). */
export function PanelSwitchDialog({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<ImpersonationTarget[] | null>(null);
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    getImpersonationTargets()
      .then((list) => { if (alive) setRows(list); })
      .catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Röyxatni yuklab bölmadi."); });
    return () => { alive = false; };
  }, []);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const map = new Map<string, ImpersonationTarget[]>();
    for (const row of rows ?? []) {
      const label = roleLabel(row.role as StaffUser["role"]);
      if (needle && ![row.fullName, row.filialName ?? "", label, row.position ?? ""].some((v) => hasText(v, needle))) continue;
      map.set(label, [...(map.get(label) ?? []), row]);
    }
    return [...map.entries()];
  }, [rows, q]);

  async function enter(id: number) {
    setBusy(id);
    setError("");
    try {
      await startImpersonation(id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Panelga kirib bölmadi.");
      setBusy(null);
    }
  }

  return (
    <Dialog title="Panelga kiriş" description="Xodimni tanlang: uning paneli parolsiz oçiladi. Tepada «Admin panelga qaytiş» tugmasi turadi." onClose={onClose} wide>
      <input className={inputClass} placeholder="Ism, rol yoki filial bö‘yiça qidiriş" value={q} onChange={(event) => setQ(event.target.value)} autoFocus />
      <ErrorNote message={error} />
      {!rows && !error && <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>}
      {rows && groups.length === 0 && <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">Hech kim topilmadi.</p>}
      {groups.map(([label, list]) => (
        <section key={label}>
          <h3 className="mb-1.5 text-sm font-semibold text-gray-700">{label} <span className="font-normal text-gray-400">{list.length}</span></h3>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
            {list.map((row) => (
              <li key={row.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-gray-900">{row.fullName}</p>
                  <p className="truncate text-xs text-gray-500">{[row.filialName ?? "Hamma filial", row.position].filter(Boolean).join(", ")}</p>
                </div>
                <button type="button" disabled={busy !== null} onClick={() => void enter(row.id)}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black disabled:opacity-50">
                  <LogIn size={14} /> {busy === row.id ? "Kirilmoqda…" : "Kiriş"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Dialog>
  );
}
