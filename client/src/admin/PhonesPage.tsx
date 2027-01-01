import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Printer, Smartphone } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { EmptyState, PageHeader, inputClass, secondaryButton, todayIso } from "./ui";

type PhoneState = "handed" | "no_phone" | "not_brought" | "sent" | "check";
type PhoneStudent = { studentId: number; fullName: string; groupId: number; groupName: string; state: PhoneState; handedAt: string | null; reasonBy: string | null };
type PhoneReport = {
  day: string;
  qrUrl: string | null;
  summary: { handed: number; check: number; noPhone: number; notBrought: number; sent: number };
  students: PhoneStudent[];
};

const STATE: Record<PhoneState, { label: string; className: string }> = {
  handed: { label: "Topşirdi", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  check: { label: "Sababi söralmagan", className: "bg-amber-50 text-amber-700 ring-amber-200" },
  sent: { label: "Qutiga yuborildi", className: "bg-blue-50 text-blue-700 ring-blue-200" },
  not_brought: { label: "Olib kelmagan", className: "bg-gray-100 text-gray-700 ring-gray-200" },
  no_phone: { label: "Telefoni yöq", className: "bg-gray-100 text-gray-700 ring-gray-200" },
};
const ORDER: PhoneState[] = ["check", "sent", "not_brought", "no_phone", "handed"];
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("sv-SE", { timeZone: "Asia/Tashkent", hour: "2-digit", minute: "2-digit" });

/** Telefon qutisi: quti yoniga qo'yiladigan QR va kunlik hisobot (kim topshirdi, kim topshirmadi va nega). */
export default function PhonesPage() {
  const [day, setDay] = useState(todayIso());
  const [report, setReport] = useState<PhoneReport | null>(null);
  const [error, setError] = useState("");
  const [qr, setQr] = useState("");
  const [filter, setFilter] = useState<"missing" | "all">("missing");

  useEffect(() => {
    let alive = true;
    setError("");
    adminApi<PhoneReport>(`/attendance/phones?date=${day}`)
      .then((data) => { if (alive) setReport(data); })
      .catch((cause: unknown) => { if (alive) setError(cause instanceof Error ? cause.message : "Hisobotni yuklab bölmadi."); });
    return () => { alive = false; };
  }, [day]);

  useEffect(() => {
    if (!report?.qrUrl) return;
    QRCode.toDataURL(report.qrUrl, { width: 720, margin: 2, errorCorrectionLevel: "M" }).then(setQr).catch(() => setQr(""));
  }, [report?.qrUrl]);

  const rows = useMemo(() => {
    const list = report?.students ?? [];
    const shown = filter === "missing" ? list.filter((row) => row.state !== "handed") : list;
    return [...shown].sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state) || a.groupName.localeCompare(b.groupName) || a.fullName.localeCompare(b.fullName));
  }, [report, filter]);

  function printQr() {
    if (!qr) return;
    const sheet = window.open("", "_blank", "width=800,height=1000");
    if (!sheet) return;
    sheet.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Telefon qutisi QR</title>
      <style>body{font-family:system-ui,sans-serif;text-align:center;margin:48px;color:#101828}h1{font-size:40px;margin:0 0 12px}p{font-size:22px;margin:0 0 28px;color:#344054}img{width:420px;height:420px}small{display:block;margin-top:24px;font-size:16px;color:#667085}</style>
      </head><body><h1>Telefoningizni qutiga soling</h1><p>va telefon kamerasi bilan QR kodni skanerlang</p><img src="${qr}" alt=""><small>Telegram oçiladi va "Telefon topşirildi" deb yoziladi</small></body></html>`);
    sheet.document.close();
    sheet.onload = () => sheet.print();
  }

  const s = report?.summary;
  const expected = s ? s.handed + s.check + s.sent + s.notBrought + s.noPhone : 0;
  const tiles = s ? [
    { label: "Topşirdi", value: s.handed, hint: expected ? `${Math.round((s.handed / expected) * 100)}%` : "", tone: "text-emerald-700" },
    { label: "Sababi söralmagan", value: s.check, hint: "öqituvçi belgilamagan", tone: "text-amber-700" },
    { label: "Qutiga yuborildi", value: s.sent, hint: "hali skanerlamagan", tone: "text-blue-700" },
    { label: "Olib kelmagan", value: s.notBrought, hint: "", tone: "text-gray-800" },
    { label: "Telefoni yöq", value: s.noPhone, hint: "", tone: "text-gray-800" },
  ] : [];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Smartphone size={20} />}
        title="Telefonlar"
        description="Öquvçi darsdan oldin telefonini qutiga soladi va QR kodni skanerlaydi. Topşirmaganlarning sababini öqituvçi belgilaydi."
        actions={<input type="date" value={day} max={todayIso()} onChange={(event) => setDay(event.target.value || todayIso())} className={`${inputClass} w-auto`} aria-label="Sana" />}
      />

      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {tiles.map((tile) => (
              <div key={tile.label} className="rounded-xl border border-gray-200 bg-white px-4 py-3">
                <p className="text-xs font-medium text-gray-500">{tile.label}</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${tile.tone}`}>{tile.value}</p>
                {tile.hint && <p className="text-xs text-gray-500">{tile.hint}</p>}
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-gray-900">{filter === "missing" ? "Topşirmaganlar" : "Barça öquvçilar"} <span className="font-normal text-gray-500">· {rows.length}</span></h2>
              <div className="flex gap-1 rounded-lg bg-gray-100 p-1 text-sm">
                {([["missing", "Topşirmaganlar"], ["all", "Hammasi"]] as const).map(([value, text]) => (
                  <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
                    className={`rounded-md px-3 py-1 font-medium ${filter === value ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"}`}>{text}</button>
                ))}
              </div>
            </div>
            {!report ? <p className="px-4 py-6 text-sm text-gray-500">Yuklanmoqda…</p> : rows.length === 0 ? (
              <EmptyState icon={<Smartphone size={20} />} title={expected ? "Hamma topşirdi" : "Bu kuni dars yöq"} text={expected ? "Kelgan öquvçilarning hammasi telefonini qutiga topşirgan." : "Tanlangan kunda darsi bor öquvçi topilmadi."} />
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-500"><th className="px-4 py-2 font-medium">Öquvçi</th><th className="px-4 py-2 font-medium">Guruh</th><th className="px-4 py-2 font-medium">Holat</th></tr></thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.studentId} className="border-t border-gray-100">
                      <td className="px-4 py-2.5 font-medium text-gray-900">{row.fullName}</td>
                      <td className="px-4 py-2.5 text-gray-600">{row.groupName}</td>
                      <td className="px-4 py-2.5">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STATE[row.state].className}`}>
                          {STATE[row.state].label}{row.state === "handed" && row.handedAt ? ` · ${timeOf(row.handedAt)}` : ""}
                        </span>
                        {row.reasonBy && row.state !== "handed" && row.state !== "check" && <span className="ml-2 text-xs text-gray-500">{row.reasonBy}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <aside className="h-fit rounded-xl border border-gray-200 bg-white p-4 text-center">
          <h2 className="text-sm font-semibold text-gray-900">Quti uçun QR kod</h2>
          <p className="mt-1 text-xs text-gray-500">Çop etib, telefon qutisi yoniga yopiştiring. Hamma filial uçun bitta.</p>
          {report && !report.qrUrl ? (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Telegram bot sozlanmagan: QR yaratib bölmaydi.</p>
          ) : qr ? <img src={qr} alt="Telefon qutisi QR kodi" className="mx-auto mt-3 h-56 w-56" /> : <div className="mx-auto mt-3 h-56 w-56 rounded-lg bg-gray-100" aria-hidden />}
          <button type="button" className={`${secondaryButton} mt-3 w-full justify-center`} disabled={!qr} onClick={printQr}><Printer size={16} /> Çop etiş</button>
        </aside>
      </div>
    </div>
  );
}
