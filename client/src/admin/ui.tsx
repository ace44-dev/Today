/* eslint-disable react-refresh/only-export-components -- umumiy yordamchilar va komponentlar bir faylda; faqat dev HMR'ga ta'sir qiladi */
import type { FormEvent, ReactNode } from "react";
import { X } from "lucide-react";

export const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-green-500 focus:ring-4 focus:ring-green-50";

export const primaryButton =
  "inline-flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50";

export const secondaryButton =
  "inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50";

export const money = (value: number) => `${new Intl.NumberFormat("uz-UZ").format(value)} so‘m`;

export const todayIso = () => new Date().toISOString().slice(0, 10);

export const daysAgoIso = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

export function Badge({ className, children }: { className: string; children: ReactNode }) {
  return <span className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ${className}`}>{children}</span>;
}

/** Modal oyna: forma bilan yoki oddiy kontent bilan. */
export function Dialog({
  title,
  onClose,
  onSubmit,
  wide,
  children,
}: {
  title: string;
  onClose: () => void;
  onSubmit?: (event: FormEvent) => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const body = (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-bold text-gray-900">{title}</h3>
        <button type="button" onClick={onClose} aria-label="Yopish" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><X size={18} /></button>
      </div>
      <div className="space-y-4">{children}</div>
    </>
  );
  const shell = `max-h-[90vh] w-full ${wide ? "max-w-2xl" : "max-w-md"} overflow-y-auto rounded-2xl bg-white p-6 shadow-xl`;
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      {onSubmit ? <form onSubmit={onSubmit} className={shell}>{body}</form> : <div className={shell}>{body}</div>}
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
