import PositionSelect from "./PositionSelect";
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Inbox, QrCode, Search } from "lucide-react";
import {
  getHrStructure, inviteApplication, type HrDepartment, listApplications, listFilialGeo, updateApplication,
  type ApplicationStatus, type FilialGeo, type HrApplication,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const STATUS: Record<ApplicationStatus, { label: string; badge: string }> = {
  new: { label: "Yangi", badge: "bg-blue-50 text-blue-700" },
  review: { label: "Ko‘rilmoqda", badge: "bg-amber-50 text-amber-700" },
  invited: { label: "Sinovga taklif", badge: "bg-green-50 text-green-700" },
  rejected: { label: "Rad etilgan", badge: "bg-gray-100 text-gray-600" },
};
const FILTERS: Array<{ id: "" | ApplicationStatus; label: string }> = [{ id: "", label: "Hammasi" }, { id: "new", label: "Yangi" }, { id: "review", label: "Ko‘rilmoqda" }, { id: "invited", label: "Taklif" }, { id: "rejected", label: "Rad" }];

/** Ariza sahifasi doim asosiy saytda ochiladi (hr. subdomenida emas). */
const publicOrigin = () => window.location.origin.replace(/\/\/hr\./, "//");
const applyLink = (filialId: number) => `${publicOrigin()}/vakansiya?f=${filialId}`;

/** HR: ishga kirish arizalari. Nomzod QR kod orqali ochiq sahifani to'ldiradi. */
export default function HrApplicationsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const [items, setItems] = useState<HrApplication[]>([]);
  const [stats, setStats] = useState<Record<ApplicationStatus, number>>({ new: 0, review: 0, invited: 0, rejected: 0 });
  const [status, setStatus] = useState<"" | ApplicationStatus>("");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<HrApplication | null>(null);
  const [qr, setQr] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await listApplications({ status: status || undefined, q: q.trim() || undefined });
      setItems(data.items); setStats(data.stats); setError("");
    } catch (err) { setError((err as Error).message); }
  }, [status, q]);
  useEffect(() => { const t = setTimeout(() => void load(), q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);

  return (
    <div>
      {embedded ? (
        <div className="mb-4 flex justify-end"><button type="button" className={secondaryButton} onClick={() => setQr(true)}><QrCode size={16} />QR kod</button></div>
      ) : (
        <PageHeader icon={<Inbox size={20} />} title="Arizalar" description="Ishga kirmoqchi bölganlar QR kod orqali ariza qoldiradi. Yaroqli nomzodni sinovga taklif qiling."
        actions={<button type="button" className={secondaryButton} onClick={() => setQr(true)}><QrCode size={16} />QR kod</button>} />
      )}
      <ErrorNote message={error} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" onClick={() => setStatus(f.id)}
            className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition-colors ${status === f.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {f.label}{f.id && <span className="ml-1.5 opacity-60">{stats[f.id]}</span>}
          </button>
        ))}
        <label className="relative ml-auto block w-full sm:w-64">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Qidiruv" />
        </label>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">
          {stats.new + stats.review + stats.invited + stats.rejected === 0 ? "Hali ariza yöq. «QR kod» tugmasi bilan filial uçun kodni oling va eşikka yopiştiring." : "Bu filtr bo‘yiça ariza yöq."}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => setOpen(a)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-gray-200 bg-white px-4 py-3 text-left transition hover:border-gray-300">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-gray-900">{a.fullName}</span>
                  <span className="block text-sm text-gray-500">{a.phone} · {a.filialName}{a.position ? ` · ${a.position}` : a.departmentName ? ` · ${a.departmentName}` : ""}</span>
                </span>
                <Badge className={STATUS[a.status].badge}>{STATUS[a.status].label}</Badge>
                <span className="text-xs text-gray-400">{a.createdAt.slice(0, 10)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && <ApplicationDialog app={open} onClose={() => setOpen(null)} onChanged={async () => { setOpen(null); await load(); }} />}
      {qr && <QrDialog onClose={() => setQr(false)} />}
    </div>
  );
}

function ApplicationDialog({ app, onClose, onChanged }: { app: HrApplication; onClose: () => void; onChanged: () => Promise<void> }) {
  const [note, setNote] = useState(app.note ?? "");
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [positionId, setPositionId] = useState("");
  useEffect(() => {
    getHrStructure().then(setStructure).catch(() => setStructure([]));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<string | null>(null);
  const locked = app.status === "invited";

  const run = async (job: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await job(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  const save = (next?: "review" | "rejected") => run(async () => { await updateApplication(app.id, { status: next, note: note.trim() || undefined }); await onChanged(); });
  const invite = () => run(async () => {
    const r = await inviteApplication(app.id, positionId ? Number(positionId) : undefined);
    setResult(r.probationStarted ? "Xodim kartasi yaratildi va sinov muddati boşlandi." : "Xodim kartasi yaratildi. Sinov sozlamasi to‘liq emas, kartadagi «Sinov» tabidan boşlang.");
  });

  return (
    <Dialog title={app.fullName} description={`${app.phone} · ${app.filialName}${app.position ? ` · ${app.position}` : app.departmentName ? ` · ${app.departmentName}` : ""}`} onClose={onClose} wide={!!app.answers?.length}>
      <ErrorNote message={error} />
      {result ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">{result}</p>
          <div className="flex justify-end"><button type="button" className={primaryButton} onClick={() => void onChanged()}>Yopiş</button></div>
        </div>
      ) : (
        <div className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Item label="Holat"><Badge className={STATUS[app.status].badge}>{STATUS[app.status].label}</Badge></Item>
            <Item label="Kelgan sana">{app.createdAt.slice(0, 10)}</Item>
            {!app.answers?.length && <>
              <Item label="Tug‘ilgan sana">{app.birthDate ?? "—"}</Item>
              <Item label="Ma’lumoti">{app.education ?? "—"}</Item>
              <Item label="Ish tajribasi" wide>{app.experience ?? "—"}</Item>
              <Item label="O‘zi haqida" wide>{app.about ?? "—"}</Item>
            </>}
          </dl>
          {!!app.answers?.length && <AnketaAnswers answers={app.answers} />}
          <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">HR izohi</span>
            <textarea className={`${inputClass} h-20 py-2`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} disabled={locked} placeholder="Suhbat natijasi, kelişilgan vaqt…" /></label>
          {!locked && structure.length > 0 && (
            <label className="block text-sm"><span className="mb-1 block font-medium text-gray-700">Lavozim (xodim kartasiga yoziladi)</span>
              <PositionSelect structure={structure} value={positionId} emptyLabel="Keyin belgilanadi" onChange={(pos) => setPositionId(pos)} />
            </label>
          )}
          {!locked && (
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => save("rejected")}>Rad etiş</button>
              <button type="button" className={secondaryButton} disabled={busy} onClick={() => save("review")}>Ko‘rilmoqda</button>
              <button type="button" className={primaryButton} disabled={busy} onClick={invite}>Sinovga taklif qiliş</button>
            </div>
          )}
          {locked && <p className="text-sm text-gray-500">Nomzod xodim kartasiga o‘tkazilgan. Davomi «Xodimlar» bölimida.</p>}
        </div>
      )}
    </Dialog>
  );
}

const Item = ({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) => (
  <div className={wide ? "sm:col-span-2" : undefined}><dt className="text-xs text-gray-500">{label}</dt><dd className="mt-0.5 whitespace-pre-wrap text-gray-900">{children}</dd></div>
);

/** Vakansiya anketasi javoblari: bo'limlar bo'yicha, savol va javob. */
function AnketaAnswers({ answers }: { answers: NonNullable<HrApplication["answers"]> }) {
  const sections = [...new Set(answers.map((a) => a.section))];
  return (
    <div className="max-h-[55vh] space-y-4 overflow-y-auto pr-1">
      {sections.map((section, i) => (
        <section key={section} className="rounded-xl border border-gray-200 bg-white">
          <h3 className="border-b border-gray-100 px-4 py-2.5 text-sm font-bold text-gray-900">{i + 1}. {section}</h3>
          <dl className="divide-y divide-gray-100">
            {answers.filter((a) => a.section === section).map((a) => (
              <div key={a.label} className="px-4 py-2.5">
                <dt className="text-xs font-medium text-gray-500">{a.label}</dt>
                <dd className="mt-0.5 whitespace-pre-line text-sm text-gray-900">{a.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}

function QrDialog({ onClose }: { onClose: () => void }) {
  const [filials, setFilials] = useState<FilialGeo[]>([]);
  const [filialId, setFilialId] = useState<number | null>(null);
  const [image, setImage] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => { listFilialGeo().then((list) => { setFilials(list); setFilialId(list[0]?.id ?? null); }).catch(() => undefined); }, []);
  const link = filialId === null ? "" : applyLink(filialId);
  useEffect(() => { if (link) QRCode.toDataURL(link, { width: 640, margin: 2, errorCorrectionLevel: "M" }).then(setImage).catch(() => setImage("")); }, [link]);

  const filial = filials.find((f) => f.id === filialId);
  return (
    <Dialog title="Ariza uçun QR kod" description="Çop etib filial eşigiga yopiştiring. Nomzod telefon kamerasi bilan skaner qilib ariza qoldiradi." onClose={onClose}>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {filials.map((f) => (
          <button key={f.id} type="button" onClick={() => setFilialId(f.id)}
            className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${filialId === f.id ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>{f.name}</button>
        ))}
      </div>
      <div className="flex flex-col items-center gap-3">
        {image ? <img src={image} alt={`${filial?.name ?? ""} filiali uçun ariza QR kodi`} width={256} height={256} className="rounded-xl border border-gray-200" /> : <div className="h-64 w-64 rounded-xl bg-gray-100" />}
        <p className="max-w-full break-all text-center text-xs text-gray-500">{link}</p>
        <div className="flex gap-2">
          <a className={secondaryButton} href={image} download={`ariza-qr-${filial?.name ?? "filial"}.png`}>PNG yuklaş</a>
          <button type="button" className={secondaryButton} onClick={() => { void navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "Nusxalandi" : "Havolani nusxalaş"}</button>
        </div>
      </div>
    </Dialog>
  );
}
