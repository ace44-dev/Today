import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, CheckCircle2, MessageSquarePlus, RotateCcw, Search, Send, UserRoundCheck, XCircle } from "lucide-react";
import { getAdminUser } from "../services/auth";
import { getAnnouncementsUnread } from "../services/announcementsApi";
import { AnnouncementsChannel, AnnouncementsRow } from "./AnnouncementsChannel";
import {
  assignTicket, createTicket, DEPARTMENT_HINT, getTickets, getTicketStaff, postTicket, seenTicket, setTicketStatus,
  STATUS_CLASS, STATUS_LABEL, type Department, type StaffUser, type Ticket,
} from "../services/ticketsApi";
import { Dialog, inputClass, primaryButton, todayIso } from "../admin/ui";
import DayInput from "./DayInput";
import { hasText } from "../lib/alphabetFold";

const ROLE: Record<string, string> = {
  superadmin: "Yoshulli", manager: "Menejer", head_manager: "Bosh menejer", accountant: "Moliyaçi", chief_accountant: "Bosh moliyaçi",
  teacher: "Öqituvçi", support_teacher: "Support öqituvçi", head_teacher: "Bosh öqituvçi", examiner: "Imtihonçi", author: "Savol tuzuvçi",
  hr: "HR", yurist: "Yurist", warehouse: "Ombor", branch: "Filial", sales: "Sotuv", project_manager: "Loyihalar",
};
const DEPARTMENTS: Department[] = ["finance", "hr", "manager", "academic", "legal", "superadmin"];
/** Murojaat qaysi kunda yozilgan: mahalliy sana (yyyy-mm-dd). */
const localDay = (iso: string) => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
type Period = "all" | "today" | "week" | "month" | "range";
const PERIODS: Array<[Period, string]> = [["all", "Hammasi"], ["today", "Bugun"], ["week", "7 kun"], ["month", "Şu oy"], ["range", "Oraliq"]];
function periodBounds(period: Period, from: string, to: string): [string, string] | null {
  const today = todayIso();
  if (period === "today") return [today, today];
  if (period === "week") { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() - 6); return [localDay(d.toISOString()), today]; }
  if (period === "month") return [`${today.slice(0, 7)}-01`, today];
  if (period === "range") return [from, to];
  return null;
}
const time = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
const dayKey = (iso: string) => new Date(iso).toDateString();
function dayLabel(iso: string) {
  const d = new Date(iso); const today = new Date(); const y = new Date(); y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Bugun";
  if (d.toDateString() === y.toDateString()) return "Keça";
  return d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });
}
function listTime(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? time(iso) : d.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
}
const AVATAR = ["bg-sky-500", "bg-emerald-500", "bg-violet-500", "bg-amber-500", "bg-rose-500", "bg-teal-500", "bg-indigo-500"];
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
function Avatar({ name, seed, size = "h-11 w-11" }: { name: string; seed: number; size?: string }) {
  return <span className={`${size} ${AVATAR[seed % AVATAR.length]} grid shrink-0 place-items-center rounded-full text-sm font-bold text-white`}>{initials(name)}</span>;
}
/** Mas'ul uchun tez javoblar. */
const QUICK = ["Körib çiqyapmiz, tez orada javob beramiz.", "Ma’lumotni tekşirdik, hammasi töğri.", "Tuzatildi, tekşirib köring.", "Batafsilroq yozing, iltimos."];

export default function TicketsPage() {
  const me = getAdminUser();
  const [data, setData] = useState<Awaited<ReturnType<typeof getTickets>> | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"inbox" | "mine">("mine");
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<Period>("all");
  const [from, setFrom] = useState(() => `${todayIso().slice(0, 7)}-01`);
  const [to, setTo] = useState(todayIso());
  const [channel, setChannel] = useState(false);
  const [announcementsUnread, setAnnouncementsUnread] = useState(0);
  const refreshAnnouncements = useCallback(() => { void getAnnouncementsUnread().then((r) => setAnnouncementsUnread(r.count)).catch(() => undefined); }, []);

  const load = useCallback(async () => {
    try {
      const next = await getTickets();
      setData(next); setError("");
      return next;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); return null; }
  }, []);
  useEffect(() => {
    void load().then((next) => { if (next && (next.canRoute || next.inbox.length > 0)) setTab("inbox"); });
  }, [load]);
  // Yangi xabarlar uchun har 20 soniyada yangilanadi.
  useEffect(() => { const timer = window.setInterval(() => { void load(); refreshAnnouncements(); }, 20000); return () => window.clearInterval(timer); }, [load, refreshAnnouncements]);
  useEffect(() => { refreshAnnouncements(); }, [refreshAnnouncements]);

  const all = useMemo(() => (tab === "inbox" ? data?.inbox : data?.mine) ?? [], [data, tab]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const bounds = periodBounds(period, from, to);
    const sorted = [...all].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .filter((t) => !bounds || (localDay(t.createdAt) >= bounds[0] && localDay(t.createdAt) <= bounds[1]));
    return q ? sorted.filter((t) => hasText(`${t.subject} ${t.authorName} ${t.posts.map((p) => p.text).join(" ")}`, q)) : sorted;
  }, [all, query, period, from, to]);
  const filtered = Boolean(query) || period !== "all";
  const open = all.find((ticket) => ticket.id === openId) ?? null;
  const showInbox = Boolean(data && (data.canRoute || data.inbox.length > 0));
  const unread = (ticket: Ticket) => tab === "mine" ? !ticket.authorSeenAt : !ticket.staffSeenAt;
  const openCount = data?.inbox.filter((t) => t.status === "new" || t.status === "in_progress").length ?? 0;

  function select(ticket: Ticket) {
    setChannel(false);
    setOpenId(ticket.id);
    if (unread(ticket)) void seenTicket(ticket.id).then(() => load()).catch(() => undefined);
  }
  function replace(ticket: Ticket) {
    setData((current) => current && ({
      ...current,
      mine: current.mine.map((item) => item.id === ticket.id ? ticket : item),
      inbox: current.inbox.map((item) => item.id === ticket.id ? ticket : item),
    }));
  }
  const clearAnnouncements = useCallback(() => setAnnouncementsUnread(0), []);
  const tabButton = (value: "inbox" | "mine", label: string) => (
    <button type="button" onClick={() => { setTab(value); setOpenId(null); setChannel(false); }}
      className={`flex-1 rounded-full px-3 py-1.5 text-sm font-semibold transition ${tab === value ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-800"}`}>{label}</button>
  );

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[520px] overflow-hidden rounded-3xl bg-white shadow-sm">
      <aside className={`${open || channel ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-gray-100 md:w-[340px]`}>
        <div className="space-y-3 px-4 pb-3 pt-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-gray-900">Murojaatlar</h1>
            <button type="button" onClick={() => setCreating(true)} title="Yangi murojaat" aria-label="Yangi murojaat"
              className="grid h-10 w-10 place-items-center rounded-full bg-green-600 text-white hover:bg-green-700"><MessageSquarePlus className="h-5 w-5" /></button>
          </div>
          <label className="flex h-10 items-center gap-2 rounded-full bg-gray-100 px-3 text-sm text-gray-500">
            <Search className="h-4 w-4" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Qidiriş" className="!h-auto w-full !rounded-none !border-0 !bg-transparent !p-0 text-gray-900 !shadow-none outline-none !ring-0" />
          </label>
          <div className="flex gap-1">
            {PERIODS.map(([value, label]) => (
              <button key={value} type="button" onClick={() => setPeriod(value)}
                className={`flex-1 whitespace-nowrap rounded-full border px-1.5 py-1 text-xs font-semibold transition ${period === value ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-600 hover:border-gray-400"}`}>{label}</button>
            ))}
          </div>
          {period === "range" && (
            <div className="flex items-center gap-2">
              <DayInput value={from} max={to} onChange={(v) => v && setFrom(v)} className={`${inputClass} !h-9 min-w-0 flex-1 text-sm`} aria-label="Boşlaniş sanasi" />
              <span className="text-gray-400">—</span>
              <DayInput value={to} min={from} onChange={(v) => v && setTo(v)} className={`${inputClass} !h-9 min-w-0 flex-1 text-sm`} aria-label="Tugaş sanasi" />
            </div>
          )}
          {showInbox && (
            <div className="flex rounded-full bg-gray-100 p-1">
              {tabButton("inbox", `Kelganlar${openCount ? ` (${openCount})` : ""}`)}
              {tabButton("mine", "Meniki")}
            </div>
          )}
        </div>
        {error && <p className="mx-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <ul className="flex-1 overflow-y-auto">
          {!filtered && <li><AnnouncementsRow active={channel} unread={announcementsUnread} onClick={() => { setOpenId(null); setChannel(true); }} /></li>}
          {!data && !error && <li className="px-4 py-6 text-sm text-gray-500">Yuklanmoqda…</li>}
          {data && list.length === 0 && (
            <li className="px-6 py-10 text-center text-sm text-gray-500">
              {filtered ? "Bu davrda yoki qidiruv böyiça murojaat yöq." : tab === "inbox" ? "Bölimingizga hali murojaat kelmagan." : "Muammo bölsa, yuqoridagi tugma bilan yozing."}
            </li>
          )}
          {list.map((ticket) => {
            const last = [...ticket.posts].reverse().find((p) => !p.system) ?? ticket.posts[ticket.posts.length - 1];
            const who = tab === "inbox" ? authorLabel(ticket) : data?.departments[ticket.department] ?? ticket.department;
            const isNew = unread(ticket);
            return (
              <li key={ticket.id}>
                <button type="button" onClick={() => select(ticket)}
                  className={`flex w-full items-center gap-3 px-4 py-2.5 text-left transition ${openId === ticket.id ? "bg-green-600 text-white" : "hover:bg-gray-50"}`}>
                  <Avatar name={who} seed={tab === "inbox" ? ticket.authorId : DEPARTMENTS.indexOf(ticket.department)} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <strong className="truncate text-sm">{ticket.subject}</strong>
                      <small className={`shrink-0 text-xs ${openId === ticket.id ? "text-green-50" : "text-gray-400"}`}>{listTime(ticket.updatedAt)}</small>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${openId === ticket.id ? "text-green-50" : "text-gray-500"}`}>
                        <b className="font-medium">{who}:</b> {last?.text ?? ""}
                      </span>
                      {isNew && openId !== ticket.id
                        ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" aria-label="yangi" />
                        : (ticket.status === "resolved" || ticket.status === "rejected") && <CheckCircle2 className={`h-4 w-4 shrink-0 ${openId === ticket.id ? "text-white" : "text-gray-300"}`} />}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>
      <main className={`${open || channel ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}>
        {channel ? (
          <AnnouncementsChannel role={me?.role ?? ""} onBack={() => setChannel(false)} onRead={clearAnnouncements} />
        ) : open ? (
          <TicketChat key={open.id} ticket={open} myId={me?.id ?? 0} staffView={tab === "inbox"} canRoute={Boolean(data?.canRoute)}
            departmentLabel={data?.departments[open.department] ?? open.department} onChange={replace} onBack={() => setOpenId(null)} />
        ) : (
          <div className="grid flex-1 place-items-center bg-[#eef3ef] p-6">
            <p className="rounded-full bg-black/10 px-4 py-1.5 text-sm text-gray-700">Suhbatni tanlang yoki yangi murojaat yozing</p>
          </div>
        )}
      </main>
      {creating && data && (
        <CreateDialog departments={data.departments} anonymousDepartments={data.anonymousDepartments} sendDepartments={data.sendDepartments ?? DEPARTMENTS} onClose={() => setCreating(false)}
          onDone={(ticket) => { setCreating(false); setTab("mine"); setOpenId(ticket.id); void load(); }} />
      )}
    </div>
  );
}

/** Muallif nomi; anonim murojaatda (superadmin va muallifga ko'rinadigan) belgi qo'shiladi. */
function authorLabel(ticket: Ticket) {
  const base = ticket.authorRole ? `${ticket.authorName} (${ROLE[ticket.authorRole] ?? ticket.authorRole})` : ticket.authorName;
  return ticket.isAnonymous && ticket.authorRole ? `${base} · anonim yuborilgan` : base;
}

function TicketChat({ ticket, myId, staffView, canRoute, departmentLabel, onChange, onBack }: {
  ticket: Ticket; myId: number; staffView: boolean; canRoute: boolean; departmentLabel: string; onChange: (ticket: Ticket) => void; onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState<"resolved" | "rejected" | null>(null);
  const [assigning, setAssigning] = useState(false);
  const closed = ticket.status === "resolved" || ticket.status === "rejected";
  const bottom = useRef<HTMLDivElement>(null);
  const counterpart = staffView ? ticket.authorName : departmentLabel;

  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [ticket.posts.length]);

  async function run(action: () => Promise<Ticket>) {
    setBusy(true); setError("");
    try { onChange(await action()); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Bajarib bölmadi."); return false; }
    finally { setBusy(false); }
  }
  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (!text.trim() || busy) return;
    if (await run(() => postTicket(ticket.id, text))) setText("");
  }
  function onKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void send(); }
  }
  const iconButton = "grid h-9 w-9 place-items-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-gray-900 disabled:opacity-40";

  return (
    <>
      <header className="flex items-center gap-3 border-b border-gray-100 px-3 py-2.5 sm:px-4">
        <button type="button" onClick={onBack} className={`${iconButton} md:hidden`} aria-label="Orqaga"><ArrowLeft className="h-5 w-5" /></button>
        <Avatar name={counterpart} seed={staffView ? ticket.authorId : DEPARTMENTS.indexOf(ticket.department)} size="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold text-gray-900">{ticket.subject}</h2>
          <p className="truncate text-xs text-gray-500">
            {staffView ? `${authorLabel(ticket)}${ticket.filialName ? ` · ${ticket.filialName}` : ""}` : departmentLabel}
            {ticket.assigneeName ? ` · mas’ul: ${ticket.assigneeName}` : ""}
          </p>
        </div>
        <span className={`hidden rounded-full px-2.5 py-1 text-xs font-semibold sm:inline ${STATUS_CLASS[ticket.status]}`}>{STATUS_LABEL[ticket.status]}</span>
        {staffView && (
          <div className="flex items-center">
            {canRoute && <button type="button" disabled={busy} onClick={() => setAssigning(true)} className={iconButton} title="Mas’ulga yönaltiriş" aria-label="Mas’ulga yönaltiriş"><UserRoundCheck className="h-5 w-5" /></button>}
            {!closed && <button type="button" disabled={busy} onClick={() => setClosing("resolved")} className={`${iconButton} hover:text-green-700`} title="Hal qilindi" aria-label="Hal qilindi"><CheckCircle2 className="h-5 w-5" /></button>}
            {!closed && <button type="button" disabled={busy} onClick={() => setClosing("rejected")} className={`${iconButton} hover:text-red-600`} title="Rad etiş" aria-label="Rad etiş"><XCircle className="h-5 w-5" /></button>}
            {closed && <button type="button" disabled={busy} onClick={() => void run(() => setTicketStatus(ticket.id, "in_progress"))} className={iconButton} title="Qayta oçiş" aria-label="Qayta oçiş"><RotateCcw className="h-5 w-5" /></button>}
          </div>
        )}
      </header>
      <div className="flex-1 overflow-y-auto bg-[#eef3ef] bg-[radial-gradient(rgba(22,101,52,0.06)_1px,transparent_1px)] [background-size:18px_18px] px-3 py-4 sm:px-6">
        <ol className="mx-auto flex max-w-3xl flex-col gap-1.5">
          {ticket.posts.map((post, index) => {
            const prev = ticket.posts[index - 1];
            const newDay = !prev || dayKey(prev.at) !== dayKey(post.at);
            const mine = post.authorId === myId;
            const grouped = prev && !prev.system && !post.system && prev.authorId === post.authorId && !newDay;
            return (
              <Fragment key={post.id}>
                {newDay && <li className="my-2 self-center rounded-full bg-black/10 px-3 py-0.5 text-xs font-medium text-gray-700">{dayLabel(post.at)}</li>}
                {post.system ? (
                  <li className="my-1 self-center rounded-full bg-black/10 px-3 py-1 text-center text-xs text-gray-700">{post.text} · {time(post.at)}</li>
                ) : (
                  <li className={`flex max-w-[85%] flex-col sm:max-w-[70%] ${mine ? "self-end" : "self-start"} ${grouped ? "" : "mt-1.5"}`}>
                    <div className={`relative rounded-2xl px-3 pb-1.5 pt-2 text-[15px] leading-snug shadow-sm ${mine ? "rounded-br-md bg-[#dcf8c6] text-gray-900" : "rounded-bl-md bg-white text-gray-900"}`}>
                      {!mine && !grouped && <b className="mb-0.5 block text-xs text-green-700">{post.authorName ?? "Xodim"}{post.authorRole ? ` · ${ROLE[post.authorRole] ?? post.authorRole}` : ""}</b>}
                      <span className="whitespace-pre-wrap break-words">{post.text}</span>
                      <small className="float-right ml-3 mt-1.5 translate-y-0.5 text-[11px] text-gray-500">{time(post.at)}</small>
                    </div>
                  </li>
                )}
              </Fragment>
            );
          })}
          {ticket.resolution && closed && (
            <li className="my-2 self-center rounded-2xl bg-white/80 px-4 py-2 text-center text-sm text-gray-700 shadow-sm">
              <b>{STATUS_LABEL[ticket.status]}:</b> {ticket.resolution}{ticket.resolvedByName ? ` · ${ticket.resolvedByName}` : ""}
            </li>
          )}
        </ol>
        <div ref={bottom} />
      </div>
      {error && <p className="bg-red-50 px-4 py-2 text-sm text-red-700">{error}</p>}
      {(!closed || !staffView) && (
        <div className="border-t border-gray-100 bg-white px-3 py-2 sm:px-4">
          {staffView && !text && (
            <div className="mb-2 flex gap-2 overflow-x-auto">
              {QUICK.map((q) => <button key={q} type="button" onClick={() => setText(q)} className="shrink-0 rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-700 hover:bg-gray-200">{q}</button>)}
            </div>
          )}
          <form onSubmit={send} className="flex items-end gap-2">
            <textarea value={text} onChange={(event) => setText(event.target.value)} onKeyDown={onKey} rows={1} maxLength={4000}
              className="max-h-40 min-h-[44px] flex-1 resize-none rounded-3xl bg-gray-100 px-4 py-2.5 text-[15px] outline-none focus:bg-gray-50 focus:ring-2 focus:ring-green-500/30"
              style={{ height: `${Math.min(160, 44 + Math.max(0, text.split("\n").length - 1) * 22)}px` }}
              placeholder={closed ? "Yozsangiz murojaat qayta oçiladi" : "Xabar yozing…"} aria-label="Xabar" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Yuboriş"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-green-600 text-white transition hover:bg-green-700 disabled:bg-gray-300"><Send className="h-5 w-5" /></button>
          </form>
        </div>
      )}
      {closing && (
        <CloseDialog status={closing} onClose={() => setClosing(null)}
          onSubmit={async (resolution) => { if (await run(() => setTicketStatus(ticket.id, closing, resolution))) setClosing(null); }} />
      )}
      {assigning && (
        <AssignDialog authorId={ticket.authorId} onClose={() => setAssigning(false)}
          onSubmit={async (userId, note) => { if (await run(() => assignTicket(ticket.id, userId, note))) setAssigning(false); }} />
      )}
    </>
  );
}

function CreateDialog({ departments, anonymousDepartments, sendDepartments, onClose, onDone }: { departments: Record<Department, string>; anonymousDepartments: Department[]; sendDepartments: readonly Department[]; onClose: () => void; onDone: (ticket: Ticket) => void }) {
  const [department, setDepartment] = useState<Department | "">("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const canBeAnonymous = Boolean(department) && anonymousDepartments.includes(department as Department);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!department) return;
    setSaving(true); setError("");
    try { onDone(await createTicket({ department, subject, text, anonymous: canBeAnonymous && anonymous })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Yuborib bölmadi."); setSaving(false); }
  }
  return (
    <Dialog title="Yangi murojaat" description="Qaysi bölimga yozişni tanlang va muammoni aniq yozing." onClose={onClose} onSubmit={submit} wide>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-gray-700">Qaysi bölimga</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DEPARTMENTS.filter((item) => sendDepartments.includes(item)).map((item) => (
            <label key={item} className={`flex cursor-pointer gap-2 rounded-[10px] border px-3 py-2.5 text-sm transition ${department === item ? "border-green-600 bg-green-50" : "border-gray-200 hover:border-green-500"}`}>
              <input type="radio" name="ticket-dept" checked={department === item} onChange={() => setDepartment(item)} className="mt-0.5 accent-green-600" />
              <span><b className="block text-gray-900">{departments[item]}</b><small className="text-gray-500">{DEPARTMENT_HINT[item]}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="text-sm font-semibold text-gray-700">Mavzu
        <input value={subject} onChange={(event) => setSubject(event.target.value)} required minLength={3} maxLength={200} className={`${inputClass} mt-1`} placeholder="Masalan: dekabr oyligim kam hisoblangan" />
      </label>
      <label className="text-sm font-semibold text-gray-700">Batafsil
        <textarea value={text} onChange={(event) => setText(event.target.value)} required minLength={5} maxLength={4000} rows={5} className={`${inputClass} mt-1 h-auto py-2`}
          placeholder="Nima böldi, qaysi sana, qança summa: qança aniq yozsangiz, şunça tez hal böladi" />
      </label>
      {canBeAnonymous && (
        <label className="flex cursor-pointer items-start gap-2 rounded-[10px] border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm">
          <input type="checkbox" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} className="mt-0.5 accent-green-600" />
          <span><b className="block text-gray-900">Anonim yuborish</b><small className="text-gray-500">Ismingiz, lavozimingiz va filialingiz bölim xodimlariga ko‘rinmaydi. Javobni «Yuborilgan» bölimida olasiz. Suiiste’mol bölsa, faqat Yoshulli muallifni ko‘ra oladi.</small></span>
        </label>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving || !department} className={`${primaryButton} w-full`}>{department ? "Yuboriş" : "Bölimni tanlang"}</button>
    </Dialog>
  );
}

function CloseDialog({ status, onClose, onSubmit }: { status: "resolved" | "rejected"; onClose: () => void; onSubmit: (resolution: string) => Promise<void> }) {
  const [text, setText] = useState("");
  return (
    <Dialog title={status === "resolved" ? "Murojaat hal qilindi" : "Murojaatni rad etiş"} description="Muallifga şu matn yuboriladi." onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); void onSubmit(text); }}>
      <label className="text-sm font-semibold text-gray-700">{status === "resolved" ? "Nima qilindi" : "Nega rad etildi"}
        <textarea value={text} onChange={(event) => setText(event.target.value)} required minLength={3} rows={3} className={`${inputClass} mt-1 h-auto py-2`} />
      </label>
      <button type="submit" className={`${primaryButton} w-full`}>Saqlaş</button>
    </Dialog>
  );
}

function AssignDialog({ authorId, onClose, onSubmit }: { authorId: number; onClose: () => void; onSubmit: (userId: number, note: string) => Promise<void> }) {
  const [staff, setStaff] = useState<StaffUser[] | null>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<number | null>(null);
  const [note, setNote] = useState("");
  useEffect(() => { getTicketStaff().then(setStaff).catch(() => setStaff([])); }, []);
  const shown = (staff ?? []).filter((user) => user.id !== authorId && hasText(`${user.fullName} ${ROLE[user.role] ?? user.role} ${user.filialName ?? ""}`, query.trim().toLowerCase())).slice(0, 60);
  return (
    <Dialog title="Mas’ulga yönaltiriş" description="Murojaatni kim hal qilişi kerak bölsa, şuni tanlang: unga xabar boradi." onClose={onClose}
      onSubmit={(event) => { event.preventDefault(); if (picked) void onSubmit(picked, note); }}>
      <input value={query} onChange={(event) => setQuery(event.target.value)} className={inputClass} placeholder="Ism, rol yoki filial böyiça qidiriş" />
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {!staff && <li className="text-sm text-gray-500">Yuklanmoqda…</li>}
        {shown.map((user) => (
          <li key={user.id}>
            <label className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm ${picked === user.id ? "bg-green-50 font-semibold text-green-800" : "hover:bg-gray-50"}`}>
              <input type="radio" name="assignee" checked={picked === user.id} onChange={() => setPicked(user.id)} className="accent-green-600" />
              {user.fullName}<small className="text-gray-500">{ROLE[user.role] ?? user.role}{user.filialName ? ` · ${user.filialName}` : ""}</small>
            </label>
          </li>
        ))}
      </ul>
      <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} className={inputClass} placeholder="Izoh (ixtiyoriy)" />
      <button type="submit" disabled={!picked} className={`${primaryButton} w-full`}>Yönaltiriş</button>
    </Dialog>
  );
}
