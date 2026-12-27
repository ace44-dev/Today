import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Eye, Megaphone, Send, Trash2 } from "lucide-react";
import { ROLE_OPTIONS } from "../admin/staffRoles";
import {
  ANNOUNCEMENT_AUTHORS, createAnnouncement, deleteAnnouncement, getAnnouncements, readAllAnnouncements, type Announcement, type Audience,
} from "../services/announcementsApi";
import { getMyFilials } from "../services/filialApi";

const AUDIENCE_LABEL: Record<Audience, string> = { staff: "Xodimlarga", students: "Öquvçilarga", all: "Hammaga" };
/** Xodim e'lonini cheklash uchun rollar: qisqa nom (qavsdagi izohsiz). */
const ROLE_CHIPS = ROLE_OPTIONS.filter((r) => r.value !== "tablet" && r.value !== "superadmin")
  .map((r) => ({ value: r.value, label: r.label.replace(/\s*\(.*\)$/, "") }));
const roleName = (role: string) => ROLE_CHIPS.find((r) => r.value === role)?.label ?? (role === "superadmin" ? "Yoshulli" : role);

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Bugun";
  if (d.toDateString() === yesterday.toDateString()) return "Keça";
  return d.toLocaleDateString("uz-UZ", { day: "numeric", month: "long", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}
const time = (iso: string) => new Date(iso).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit" });

/** Murojaatlar ro'yxati tepasidagi qadalgan "E'lonlar" qatori. */
export function AnnouncementsRow({ active, unread, onClick }: { active: boolean; unread: number; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick}
      className={`flex w-full items-center gap-3 border-b border-gray-100 px-4 py-2.5 text-left transition ${active ? "bg-green-600 text-white" : "hover:bg-gray-50"}`}>
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${active ? "bg-white/20" : "bg-amber-100 text-amber-700"}`}>
        <Megaphone className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block truncate text-sm">E’lonlar</strong>
        <span className={`block truncate text-sm ${active ? "text-green-50" : "text-gray-500"}`}>Rahbariyatdan xabarlar</span>
      </span>
      {unread > 0 && !active && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-green-600 px-1.5 text-xs font-semibold text-white">{unread}</span>}
    </button>
  );
}

export function AnnouncementsChannel({ role, onBack, onRead }: { role: string; onBack: () => void; onRead: () => void }) {
  const [items, setItems] = useState<Announcement[] | null>(null);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  const canPost = ANNOUNCEMENT_AUTHORS.includes(role);

  useEffect(() => {
    let alive = true;
    getAnnouncements()
      .then((rows) => { if (alive) setItems(rows); return readAllAnnouncements(); })
      .then(() => onRead())
      .catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); });
    return () => { alive = false; };
  }, [onRead]);

  // Telegram kanalidek: eskisi tepada, yangisi pastda.
  const ordered = useMemo(() => [...(items ?? [])].reverse(), [items]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [ordered.length]);

  async function remove(item: Announcement) {
    if (!window.confirm(`“${item.title}” e’lonini öçirasizmi? U hamma uçun yöqoladi.`)) return;
    try {
      await deleteAnnouncement(item.id);
      setItems((current) => current?.filter((row) => row.id !== item.id) ?? null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Öçirib bölmadi."); }
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-gray-100 px-4 py-3">
        <button type="button" onClick={onBack} className="grid h-9 w-9 place-items-center rounded-full text-gray-500 hover:bg-gray-100 md:hidden" aria-label="Orqaga">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <span className="grid h-10 w-10 place-items-center rounded-full bg-amber-100 text-amber-700"><Megaphone className="h-5 w-5" /></span>
        <div className="min-w-0">
          <h2 className="truncate font-semibold text-gray-900">E’lonlar</h2>
          <p className="truncate text-xs text-gray-500">{canPost ? "Siz yozgan e’lon tanlangan xodim yoki öquvçilarga Telegram orqali ham boradi" : "Rahbariyatdan kelgan xabarlar"}</p>
        </div>
      </header>
      <div className="flex-1 overflow-y-auto bg-[#eef3ef] px-3 py-4 sm:px-6">
        {error && <p className="mx-auto mb-3 max-w-xl rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {!items && !error && <p className="text-center text-sm text-gray-500">Yuklanmoqda…</p>}
        {items && items.length === 0 && (
          <p className="mx-auto mt-10 w-fit rounded-full bg-black/10 px-4 py-1.5 text-sm text-gray-700">{canPost ? "Hali e’lon yöq. Birinçisini pastda yozing." : "Hali e’lon yöq."}</p>
        )}
        <div className="mx-auto flex max-w-2xl flex-col gap-2">
          {ordered.map((item, index) => {
            const newDay = index === 0 || dayLabel(ordered[index - 1].createdAt) !== dayLabel(item.createdAt);
            return (
              <Fragment key={item.id}>
                {newDay && <p className="my-2 self-center rounded-full bg-black/10 px-3 py-0.5 text-xs font-medium text-gray-700">{dayLabel(item.createdAt)}</p>}
                <article className="rounded-2xl rounded-tl-md bg-white px-4 py-3 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-semibold text-gray-900">{item.title}</h3>
                    {item.canDelete && (
                      <button type="button" onClick={() => void remove(item)} className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="E’lonni öçiriş" title="Öçiriş">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap text-[15px] leading-relaxed text-gray-800">{item.body}</p>
                  <footer className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span className="font-medium text-green-700">{item.authorName ?? "Rahbariyat"}{item.authorRole ? `, ${roleName(item.authorRole)}` : ""}</span>
                    {canPost && (
                      <span className="rounded-full bg-gray-100 px-2 py-0.5">
                        {AUDIENCE_LABEL[item.audience]}{item.roles?.length ? ` (${item.roles.map(roleName).join(", ")})` : ""}, {item.filialName ?? "hamma filial"}
                      </span>
                    )}
                    <span className="ml-auto flex items-center gap-2">
                      {item.canDelete && <span className="flex items-center gap-1" title="Neçta xodim öqidi"><Eye className="h-3.5 w-3.5" />{item.readCount}</span>}
                      {time(item.createdAt)}
                    </span>
                  </footer>
                </article>
              </Fragment>
            );
          })}
          <div ref={bottom} />
        </div>
      </div>
      {canPost && <Composer role={role} onSent={(row) => setItems((current) => [row, ...(current ?? [])])} />}
    </>
  );
}

function Composer({ role, onSent }: { role: string; onSent: (row: Announcement) => void }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<Audience>("staff");
  const [filialId, setFilialId] = useState<number | null>(null);
  const [roles, setRoles] = useState<string[]>([]);
  const [filials, setFilials] = useState<{ id: number; name: string }[]>([]);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const audiences: Audience[] = role === "hr" ? ["staff"] : ["staff", "students", "all"];

  useEffect(() => { void getMyFilials().then(setFilials).catch(() => undefined); }, []);

  const target = `${AUDIENCE_LABEL[audience]}${audience !== "students" && roles.length ? ` (${roles.map(roleName).join(", ")})` : ""}, ${filials.find((f) => f.id === filialId)?.name ?? "hamma filial"}`;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!window.confirm(`E’lon yuborilsinmi?\n\nKimga: ${target}\nTelegram orqali ham boradi, qaytarib bölmaydi.`)) return;
    setSaving(true); setError("");
    try {
      const row = await createAnnouncement({ title: title.trim(), body: body.trim(), audience, filialId, roles: audience === "students" || !roles.length ? null : roles });
      onSent(row); setTitle(""); setBody(""); setRoles([]); setOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Yuborib bölmadi."); }
    finally { setSaving(false); }
  }

  if (!open) {
    return (
      <div className="border-t border-gray-100 p-3">
        <button type="button" onClick={() => setOpen(true)} className="flex h-11 w-full items-center gap-2 rounded-full bg-gray-100 px-4 text-left text-sm text-gray-500 hover:bg-gray-200">
          <Megaphone className="h-4 w-4" /> Yangi e’lon yoziş…
        </button>
      </div>
    );
  }

  const chip = (active: boolean) => `rounded-full px-3 py-1 text-sm font-medium transition ${active ? "bg-green-600 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`;
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-3 border-t border-gray-100 bg-white p-4">
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} required minLength={3} placeholder="Sarlavha, masalan: Ertaga yig‘ilish"
        className="h-11 w-full rounded-xl border border-gray-200 px-3 text-[15px] font-semibold outline-none focus:border-green-500" autoFocus />
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} required minLength={5} rows={4} placeholder="E’lon matni"
        className="w-full resize-y rounded-xl border border-gray-200 px-3 py-2 text-[15px] outline-none focus:border-green-500" />
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-16 text-sm text-gray-500">Kimga</span>
        {audiences.map((value) => <button key={value} type="button" className={chip(audience === value)} onClick={() => setAudience(value)}>{AUDIENCE_LABEL[value]}</button>)}
        <select value={filialId ?? ""} onChange={(e) => setFilialId(e.target.value ? Number(e.target.value) : null)}
          className="h-9 rounded-full border border-gray-200 bg-white px-3 text-sm outline-none focus:border-green-500" aria-label="Filial">
          <option value="">Hamma filial</option>
          {filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </div>
      {audience !== "students" && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="w-16 text-sm text-gray-500">Xodimlar</span>
          <button type="button" className={chip(roles.length === 0)} onClick={() => setRoles([])}>Hammasi</button>
          {ROLE_CHIPS.map((r) => (
            <button key={r.value} type="button" className={chip(roles.includes(r.value))}
              onClick={() => setRoles((current) => current.includes(r.value) ? current.filter((x) => x !== r.value) : [...current, r.value])}>{r.label}</button>
          ))}
        </div>
      )}
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="flex items-center justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-full px-4 text-sm font-medium text-gray-600 hover:bg-gray-100">Bekor</button>
        <button type="submit" disabled={saving} className="flex h-10 items-center gap-2 rounded-full bg-green-600 px-5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-60">
          <Send className="h-4 w-4" /> {saving ? "Yuborilmoqda…" : "Yuboriş"}
        </button>
      </div>
    </form>
  );
}
