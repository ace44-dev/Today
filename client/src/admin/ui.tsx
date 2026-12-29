/* eslint-disable react-refresh/only-export-components -- umumiy yordamchilar va komponentlar bir faylda; faqat dev HMR'ga ta'sir qiladi */
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { uzNum } from "../lib/num";

export const inputClass =
  "h-10 w-full rounded-[10px] border border-gray-200 bg-white px-3.5 text-sm text-gray-900 outline-none transition focus:border-green-500 focus:ring-4 focus:ring-green-500/20";

export const primaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-[10px] bg-green-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700 disabled:opacity-50";

export const secondaryButton =
  "inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-700 transition hover:border-green-500 hover:bg-green-50 disabled:opacity-50";

/** Sahifa sarlavhasi: belgi + nom + izoh, o'ngda amallar. Barcha bo'limlarda bir xil ko'rinadi. */
export function PageHeader({ icon, title, description, actions }: { icon: ReactNode; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="admin-page-title">
      <span className="admin-page-icon">{icon}</span>
      <div className="min-w-0">
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2 lg:shrink-0 lg:flex-nowrap">{actions}</div>}
    </div>
  );
}

export const money = (value: number) => `${uzNum.format(value)} söm`;

/** Mahalliy (Toshkent) sana: UTC bo'yicha olinsa, tun 00:00–05:00 da kechagi kun chiqib qoladi. */
const localIso = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export const todayIso = () => localIso(new Date());

export const daysAgoIso = (days: number) => localIso(new Date(Date.now() - days * 86_400_000));

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${className}`}>{children}</span>;
}

/**
 * Qo'lda yozilgan modallar uchun (results-modal): Esc bilan yopish, sahifa aylanishini bloklash,
 * fokusni oyna ichiga olish va yopilgach qaytarish. Modal ichida bir marta render qilinadi.
 */
export function ModalEffects({ onClose, selector = ".results-modal" }: { onClose: () => void; selector?: string }) {
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = document.querySelector<HTMLElement>(selector);
    panel?.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])")?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [selector]);
  return null;
}

/**
 * Modal oyna: forma bilan yoki oddiy kontent bilan.
 * Esc bilan yopiladi, ochiq vaqtda sahifa aylanmaydi, fokus oyna ichida boshlanadi va yopilgach qaytadi.
 * Sarlavha doim ko'rinadi, uzun kontent oyna ichida aylanadi; tor ekranda pastdan chiqadi.
 */
export function Dialog({
  title,
  description,
  onClose,
  onSubmit,
  wide,
  large,
  children,
}: {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  onSubmit?: (event: FormEvent) => void;
  wide?: boolean;
  /** Katta ish oynasi (test tuzish kabi): kompyuterda ekranning ~80 % ini egallaydi. */
  large?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>("input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])");
    (first ?? panel?.querySelector<HTMLElement>("button"))?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  const className = `mg-modal flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[88vh] sm:rounded-2xl ${large ? "sm:h-[86vh] sm:w-[80vw] sm:max-w-[1280px]" : wide ? "sm:max-w-2xl" : "sm:max-w-md"}`;
  const inner = (
    <>
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-100 px-6 py-4">
        <div className="min-w-0">
          <h3 id={titleId} className="text-lg font-bold leading-7 text-gray-900">{title}</h3>
          {description && <p className="mt-0.5 text-sm text-gray-500">{description}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label="Yopiş" className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">{children}</div>
    </>
  );
  return (
    <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="mg-overlay fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
      {onSubmit
        ? <form ref={panelRef as React.RefObject<HTMLFormElement>} onSubmit={onSubmit} className={className}>{inner}</form>
        : <section ref={panelRef} className={className}>{inner}</section>}
    </div>
  );
}

/**
 * Pul bilan bog'liq amalni saqlashdan oldingi tasdiqlash oynasi: kiritilgan ma'lumotlar jadvali, "Orqaga" va "Tasdiqlayman" tugmalari.
 * Amal faqat `onConfirm` chaqirilganda bajariladi; saqlash vaqtida oyna yopilmaydi.
 */
export function ConfirmDialog({ title = "Tasdiqlaysizmi?", description = "Ma‘lumotlarni tekşiring. Saqlagandan keyin o‘zgartirish qiyin bölishi mumkin.", rows, confirmLabel = "Tasdiqlayman, saqlaş", busy = false, error, onBack, onConfirm, onClose }: {
  title?: string;
  description?: ReactNode;
  rows: [string, ReactNode][];
  confirmLabel?: string;
  busy?: boolean;
  error?: string;
  onBack: () => void;
  onConfirm: () => void;
  onClose?: () => void;
}) {
  return (
    <Dialog title={title} description={description} onClose={busy ? () => undefined : (onClose ?? onBack)}>
      {error && <p role="alert" className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">{error}</p>}
      <dl className="divide-y divide-gray-100 rounded-[10px] border border-gray-200 bg-gray-50 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 px-3.5 py-2.5"><dt className="shrink-0 text-gray-500">{label}</dt><dd className="text-right font-semibold text-gray-900">{value}</dd></div>
        ))}
      </dl>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" disabled={busy} onClick={onBack} className={`${secondaryButton} justify-center`}>Orqaga</button>
        <button type="button" disabled={busy} onClick={onConfirm} className={`${primaryButton} justify-center`}>{busy ? "Saqlanmoqda…" : confirmLabel}</button>
      </div>
    </Dialog>
  );
}

/**
 * O'ngdan chiqadigan tafsilot paneli (ro'yxat kontekstini yo'qotmaydi). Esc, tashqariga bosish va ✕ bilan yopiladi,
 * fokus panel ichida boshlanadi va yopilgach qaytadi. Telefonda to'liq kenglikda ochiladi.
 */
export function Drawer({ title, subtitle, actions, footer, onClose, children }: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="mg-overlay fixed inset-0 z-[60] flex justify-end bg-black/40" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-labelledby={titleId} className="mg-modal mg-drawer flex h-full w-full max-w-[520px] flex-col bg-white shadow-2xl sm:rounded-l-3xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-6 py-4">
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Yopiş" className="grid h-9 w-9 place-items-center rounded-lg text-gray-500 transition hover:bg-gray-100 hover:text-gray-800"><X size={18} /></button>
          <div className="flex items-center gap-1">{actions}</div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="px-6 pb-2 pt-5">
            <h2 id={titleId} className="text-2xl font-bold leading-8 text-gray-900">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && <div className="shrink-0 border-t border-gray-100 px-6 py-4">{footer}</div>}
      </aside>
    </div>
  );
}

export function EmptyState({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="p-10 text-center">
      <div className="mx-auto flex justify-center text-gray-400">{icon}</div>
      <h3 className="mt-4 font-bold text-gray-900">{title}</h3>
      <p className="mt-2 text-sm text-gray-500">{text}</p>
    </div>
  );
}

/** Jadvallarni Excel'da ochiladigan CSV sifatida yuklab olish. */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const cell = (value: string | number) => {
    const text = String(value);
    const safe = /^[=+\-@]/.test(text) ? `'${text}` : text; // formula in'ektsiyasidan himoya
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [header, ...rows].map((row) => row.map(cell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
