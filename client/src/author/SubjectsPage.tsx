import { useState, type FormEvent } from "react";
import { ListPlus, Plus, Trash2 } from "lucide-react";
import { createPaperSubject, deletePaperSubject, updatePaperSubject, type PaperSubject } from "../services/academicApi";
import { Dialog, PageHeader, inputClass, primaryButton } from "../admin/ui";
import { ErrorNote } from "../admin/studentUi";
import { reloadPaperPages, usePaperPages } from "./paperPages";

/** Imtihon fanlari: ro'yxatga yangi fan qo'shiladi, u chap menyuda o'z sahifasi bilan chiqadi. */
export default function SubjectsPage() {
  const { rows, ready, error: loadError } = usePaperPages();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true); setError(""); setNotice("");
    try { await action(); await reloadPaperPages(); setNotice(done); }
    catch (e) { setError(e instanceof Error ? e.message : "Amal bajarilmadi."); }
    finally { setBusy(false); }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    await run(() => createPaperSubject({ name: name.trim() }), `“${name.trim()}” fani qö‘şildi: u chap menyuda ço‘qdi.`);
    setAdding(false); setName("");
  };

  const remove = (row: PaperSubject) => {
    if (!window.confirm(`“${row.name}” fani öçiriladi. Davom etasizmi?`)) return;
    void run(() => deletePaperSubject(row.id), `“${row.name}” fani öçirildi.`);
  };

  return (
    <div className="au-page">
      <PageHeader
        icon={<ListPlus size={24} />}
        title="Imtihon fanlari"
        description="Fan qö‘şsangiz, chap menyuda o‘z sahifasi paydo bö‘ladi."
        actions={<button type="button" className={primaryButton} onClick={() => setAdding(true)}><Plus size={16} /> Fan qö‘şiş</button>}
      />
      <ErrorNote message={error || loadError} />
      {notice && <p className="au-notice" role="status">{notice}</p>}

      <div className="au-card is-flush">
        {!ready ? <p className="au-empty">Yuklanmoqda…</p> : (
          <ul className="au-list au-subjects">
            {rows.map((row) => (
              <li key={row.id} className={row.isActive ? "" : "is-off"}>
                <span><b>{row.name}</b></span>
                <label className="au-switch">
                  <input type="checkbox" checked={row.isActive} disabled={busy}
                    onChange={(e) => void run(() => updatePaperSubject(row.id, { isActive: e.target.checked }), e.target.checked ? `“${row.name}” yoqildi.` : `“${row.name}” yashirildi (varaqlari saqlanadi).`)} />
                  <span>{row.isActive ? "Faol" : "Yashirin"}</span>
                </label>
                <button type="button" className="au-icon-btn is-danger" title="Öçiriş" aria-label={`${row.name} fanini öçiriş`} disabled={busy} onClick={() => remove(row)}><Trash2 size={16} /></button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {adding && (
        <Dialog title="Yangi imtihon fani" onClose={() => setAdding(false)} onSubmit={submit}>
          <div className="au-form">
            <label>Fan nomi<input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan: Fransuz tili" minLength={2} maxLength={100} required /></label>
          </div>
          <div className="au-dialog-actions">
            <button type="button" className="au-link" onClick={() => setAdding(false)}>Bekor qiliş</button>
            <button type="submit" className={primaryButton} disabled={busy || name.trim().length < 2}>Qö‘şiş</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
