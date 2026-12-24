import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { CheckCircle2, MessageSquarePlus, Send, UserRoundCheck, XCircle } from "lucide-react";
import { getAdminUser } from "../services/auth";
import {
  assignTicket, createTicket, DEPARTMENT_HINT, getTickets, getTicketStaff, postTicket, seenTicket, setTicketStatus,
  STATUS_CLASS, STATUS_LABEL, type Department, type StaffUser, type Ticket,
} from "../services/ticketsApi";
import { Dialog, EmptyState, inputClass, PageHeader, primaryButton, secondaryButton } from "../admin/ui";

const ROLE: Record<string, string> = {
  superadmin: "Superadmin", manager: "Menejer", head_manager: "Bosh menejer", accountant: "Moliyaçi", chief_accountant: "Bosh moliyaçi",
  teacher: "Öqituvçi", support_teacher: "Support teacher", head_teacher: "Head teacher", examiner: "Imtihonçi", author: "Savol tuzuvçi",
  hr: "HR", yurist: "Yurist", warehouse: "Ombor", branch: "Filial",
};
const DEPARTMENTS: Department[] = ["finance", "hr", "manager", "academic", "legal", "superadmin"];
const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function TicketsPage() {
  const me = getAdminUser();
  const [data, setData] = useState<Awaited<ReturnType<typeof getTickets>> | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"inbox" | "mine">("mine");
  const [openId, setOpenId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);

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

  const list = useMemo(() => (tab === "inbox" ? data?.inbox : data?.mine) ?? [], [data, tab]);
  const open = list.find((ticket) => ticket.id === openId) ?? null;
  const showInbox = Boolean(data && (data.canRoute || data.inbox.length > 0));
  const unread = (ticket: Ticket) => tab === "mine" ? !ticket.authorSeenAt : !ticket.staffSeenAt;

  function select(ticket: Ticket) {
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

  return (
    <div className="space-y-5">
      <PageHeader icon={<MessageSquarePlus className="h-5 w-5" />} title="Murojaatlar"
        description="Işingizdagi muammo böyiça kerakli bölimga yozing (masalan: oyligim notöğri hisoblangan). Bölim yoki superadmin murojaatni mas’ul xodimga yönaltiradi, javob şu yerda va bildirişnomada keladi."
        actions={<button type="button" onClick={() => setCreating(true)} className={primaryButton}><MessageSquarePlus className="h-4 w-4" />Yangi murojaat</button>} />
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {showInbox && (
        <div className="flex gap-2">
          <button type="button" onClick={() => { setTab("inbox"); setOpenId(null); }} className={tab === "inbox" ? primaryButton : secondaryButton}>
            Menga kelganlar{data ? ` (${data.inbox.filter((t) => t.status === "new" || t.status === "in_progress").length})` : ""}
          </button>
          <button type="button" onClick={() => { setTab("mine"); setOpenId(null); }} className={tab === "mine" ? primaryButton : secondaryButton}>Mening murojaatlarim</button>
        </div>
      )}
      {!data && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {data && list.length === 0 && (
        <EmptyState icon={<MessageSquarePlus className="h-6 w-6" />} title={tab === "inbox" ? "Sizga murojaat yöq" : "Hali murojaat yozmagansiz"}
          text={tab === "inbox" ? "Bölimingizga yoki sizga yönaltirilgan murojaatlar şu yerda çiqadi." : "«Yangi murojaat» tugmasi bilan muammoingizni yozing."} />
      )}
      {list.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-[minmax(280px,380px)_1fr]">
          <ul className="space-y-2">
            {list.map((ticket) => (
              <li key={ticket.id}>
                <button type="button" onClick={() => select(ticket)}
                  className={`w-full rounded-2xl border bg-white px-4 py-3 text-left transition ${openId === ticket.id ? "border-green-600 ring-2 ring-green-500/20" : "border-gray-200 hover:border-green-500"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-sm text-gray-900">{unread(ticket) && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-green-600" aria-label="yangi" />}{ticket.subject}</strong>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[ticket.status]}`}>{STATUS_LABEL[ticket.status]}</span>
                  </div>
                  <small className="mt-1 block text-gray-500">
                    {tab === "inbox" ? authorLabel(ticket) : data?.departments[ticket.department]}
                    {ticket.assigneeName ? ` → ${ticket.assigneeName}` : ""} · {when(ticket.updatedAt)}
                  </small>
                </button>
              </li>
            ))}
          </ul>
          {open ? (
            <TicketDetail key={open.id} ticket={open} myId={me?.id ?? 0} staffView={tab === "inbox"} canRoute={Boolean(data?.canRoute)}
              departmentLabel={data?.departments[open.department] ?? open.department} onChange={replace} />
          ) : (
            <p className="rounded-2xl border border-dashed border-gray-200 bg-white/60 p-8 text-center text-sm text-gray-500">Çapdan murojaatni tanlang.</p>
          )}
        </div>
      )}
      {creating && data && (
        <CreateDialog departments={data.departments} anonymousDepartments={data.anonymousDepartments} onClose={() => setCreating(false)}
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

function TicketDetail({ ticket, myId, staffView, canRoute, departmentLabel, onChange }: {
  ticket: Ticket; myId: number; staffView: boolean; canRoute: boolean; departmentLabel: string; onChange: (ticket: Ticket) => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState<"resolved" | "rejected" | null>(null);
  const [assigning, setAssigning] = useState(false);
  const closed = ticket.status === "resolved" || ticket.status === "rejected";

  async function run(action: () => Promise<Ticket>) {
    setBusy(true); setError("");
    try { onChange(await action()); return true; }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Bajarib bölmadi."); return false; }
    finally { setBusy(false); }
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    if (await run(() => postTicket(ticket.id, text))) setText("");
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{ticket.subject}</h2>
          <p className="text-xs text-gray-500">
            {departmentLabel} · {authorLabel(ticket)}{ticket.filialName ? ` · ${ticket.filialName}` : ""}
          </p>
          {ticket.assigneeName && <p className="mt-1 text-xs text-gray-600">Mas’ul: <b>{ticket.assigneeName}</b>{ticket.assignedByName ? ` (yönaltirgan: ${ticket.assignedByName})` : ""}</p>}
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_CLASS[ticket.status]}`}>{STATUS_LABEL[ticket.status]}</span>
      </div>
      {staffView && (
        <div className="mt-3 flex flex-wrap gap-2">
          {canRoute && <button type="button" disabled={busy} onClick={() => setAssigning(true)} className={`${secondaryButton} h-9`}><UserRoundCheck className="h-4 w-4" />Mas’ulga yönaltiriş</button>}
          {!closed && <button type="button" disabled={busy} onClick={() => setClosing("resolved")} className={`${primaryButton} h-9`}><CheckCircle2 className="h-4 w-4" />Hal qilindi</button>}
          {!closed && <button type="button" disabled={busy} onClick={() => setClosing("rejected")} className={`${secondaryButton} h-9`}><XCircle className="h-4 w-4" />Rad etiş</button>}
          {closed && <button type="button" disabled={busy} onClick={() => void run(() => setTicketStatus(ticket.id, "in_progress"))} className={`${secondaryButton} h-9`}>Qayta oçiş</button>}
        </div>
      )}
      <ol className="mt-4 space-y-3">
        {ticket.posts.map((post) => post.system ? (
          <li key={post.id} className="text-center text-xs text-gray-500">{post.text} · {when(post.at)}</li>
        ) : (
          <li key={post.id} className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${post.authorId === myId ? "ml-auto bg-green-50 text-green-900" : "bg-gray-50 text-gray-800"}`}>
            <small className="mb-0.5 block text-xs font-semibold text-gray-500">{post.authorName ?? "Xodim"}{post.authorRole ? ` · ${ROLE[post.authorRole] ?? post.authorRole}` : ""} · {when(post.at)}</small>
            <p className="whitespace-pre-wrap">{post.text}</p>
          </li>
        ))}
      </ol>
      {ticket.resolution && closed && <p className="mt-3 rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700"><b>Natija:</b> {ticket.resolution}{ticket.resolvedByName ? ` (${ticket.resolvedByName})` : ""}</p>}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {(!closed || !staffView) && (
        <form onSubmit={send} className="mt-4 flex gap-2">
          <textarea value={text} onChange={(event) => setText(event.target.value)} rows={2} maxLength={4000} className={`${inputClass} h-auto py-2`}
            placeholder={closed ? "Yozsangiz murojaat qayta oçiladi" : "Javob yozing"} />
          <button type="submit" disabled={busy || !text.trim()} className={`${primaryButton} shrink-0`}><Send className="h-4 w-4" />Yuboriş</button>
        </form>
      )}
      {closing && (
        <CloseDialog status={closing} onClose={() => setClosing(null)}
          onSubmit={async (resolution) => { if (await run(() => setTicketStatus(ticket.id, closing, resolution))) setClosing(null); }} />
      )}
      {assigning && (
        <AssignDialog authorId={ticket.authorId} onClose={() => setAssigning(false)}
          onSubmit={async (userId, note) => { if (await run(() => assignTicket(ticket.id, userId, note))) setAssigning(false); }} />
      )}
    </section>
  );
}

function CreateDialog({ departments, anonymousDepartments, onClose, onDone }: { departments: Record<Department, string>; anonymousDepartments: Department[]; onClose: () => void; onDone: (ticket: Ticket) => void }) {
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
          {DEPARTMENTS.map((item) => (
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
          <span><b className="block text-gray-900">Anonim yuborish</b><small className="text-gray-500">Ismingiz, lavozimingiz va filialingiz bölim xodimlariga ko‘rinmaydi. Javobni «Yuborilgan» bölimida olasiz. Suiiste’mol bölsa, faqat superadmin muallifni ko‘ra oladi.</small></span>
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
  const shown = (staff ?? []).filter((user) => user.id !== authorId && `${user.fullName} ${ROLE[user.role] ?? user.role} ${user.filialName ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 60);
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
