import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bell, CheckCheck } from "lucide-react";

import { getMyNotifications, markAllNotificationsRead, markNotificationRead, type UserNotification } from "../services/tasksApi";
import { dmy } from "../services/dates";

const POLL_MS = 30_000;

function ago(iso: string): string {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return "hozir";
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} soat oldin`;
  return dmy(new Date(iso));
}

function NotificationRow({ item, href, onRead, children }: { item: UserNotification; href: string | null; onRead: () => void; children: ReactNode }) {
  const className = `block w-full border-b border-gray-50 px-4 py-3 text-left hover:bg-gray-50 ${item.readAt ? "" : "bg-green-50/60"}`;
  return href ? (
    <a href={href} onClick={onRead} className={className}>{children}</a>
  ) : (
    <button type="button" onClick={onRead} className={className}>{children}</button>
  );
}

/** Bildirishnomalar qo'ng'irog'i: o'qilmaganlar soni va ro'yxat; bosilsa vazifalar sahifasiga olib boradi. */
export default function NotificationBell({ tasksHref, spine = false }: { tasksHref?: string; spine?: boolean }) {
  const [open, setOpen] = useState(false);
  const [place, setPlace] = useState<CSSProperties>({});
  const [items, setItems] = useState<UserNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await getMyNotifications();
      setItems(data.items);
      setUnread(data.unread);
    } catch {
      /* tarmoq xatosi: keyingi so'rovda qayta uriniladi */
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  async function readAll() {
    await markAllNotificationsRead().catch(() => undefined);
    await load();
  }

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-label={unread ? `Bildirishnomalar: ${unread} ta yangi` : "Bildirişnomalar"}
        aria-expanded={open}
        onClick={(event) => {
          if (spine && !open) {
            // Yon panel ichida kesilmasligi uchun menyu tugmaning o'ng tomonida `fixed` ochiladi.
            const rect = event.currentTarget.getBoundingClientRect();
            setPlace({ position: "fixed", left: rect.right + 12, bottom: Math.max(12, window.innerHeight - rect.bottom - 4), marginTop: 0 });
          }
          setOpen((value) => !value);
          void load();
        }}
        className={spine ? "bf-spine-link bf-bell" : "relative grid h-10 w-10 place-items-center rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"}
      >
        <Bell size={19} strokeWidth={1.9} />
        {spine && <span>Bildirişnomalar</span>}
        {spine && unread > 0 && <b className="bf-badge">{unread > 99 ? "99+" : unread}</b>}
        {!spine && unread > 0 && (
          <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-red-500 px-1 text-[11px] font-bold leading-5 text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Bildirişnomalar" style={spine ? place : undefined} className={`${spine ? "z-[200]" : "absolute right-0 z-50 mt-2"} w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-gray-200 bg-white text-left shadow-xl`}>
          <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
            <strong className="text-sm text-gray-900">Bildirişnomalar</strong>
            {unread > 0 && (
              <button type="button" onClick={() => void readAll()} className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 hover:underline">
                <CheckCheck size={14} /> Hammasini öqilgan qiliş
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-gray-500">Bildirişnomalar yöq</li>}
            {items.map((item) => (
              <li key={item.id}>
                <NotificationRow item={item} href={item.taskId && tasksHref ? tasksHref : null} onRead={() => { if (!item.readAt) void markNotificationRead(item.id).then(load); }}>
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-900">{item.title}</span>
                    {!item.readAt && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-red-500" />}
                  </span>
                  {item.body && <span className="mt-0.5 block whitespace-pre-line text-xs text-gray-600">{item.body}</span>}
                  <span className="mt-1 block text-[11px] text-gray-400">{ago(item.createdAt)}</span>
                </NotificationRow>
              </li>
            ))}
          </ul>
          {tasksHref && (
            <a href={tasksHref} className="block border-t border-gray-100 px-4 py-2.5 text-center text-sm font-semibold text-green-700 hover:bg-gray-50">
              Barça vazifalar
            </a>
          )}
        </div>
      )}
    </div>
  );
}
