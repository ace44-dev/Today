import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { copyText } from "../lib/copyText";
import { Dialog, primaryButton, secondaryButton } from "./ui";

export type StudentCredentials = { accessCode: string; password: string; fullName: string };

function CopyRow({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<"idle" | "ok" | "failed">("idle");
  const copy = () => {
    void copyText(value).then((ok) => { setState(ok ? "ok" : "failed"); window.setTimeout(() => setState("idle"), 2000); });
  };
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</div>
        <div className="select-all font-mono text-lg font-bold tracking-wider text-gray-900">{value}</div>
      </div>
      <button type="button" onClick={copy} className={secondaryButton} aria-label={`${label}ni nusxalash`}>
        {state === "ok" ? <><Check size={15} /> Nusxalandi</> : state === "failed" ? "Qo‘lda belgilang" : <><Copy size={15} /> Nusxa</>}
      </button>
    </div>
  );
}

/** O'quvchi paneliga kirish kodi va paroli. Parol faqat shu oynada, bir marta ko'rsatiladi. */
export default function CredentialsDialog({ credentials, onClose }: { credentials: StudentCredentials; onClose: () => void }) {
  const both = `Today Ta’lim o‘quvchi paneli\nKod: ${credentials.accessCode}\nParol: ${credentials.password}`;
  const [state, setState] = useState<"idle" | "ok" | "failed">("idle");
  return (
    <Dialog title={credentials.fullName} description="O‘quvchi paneliga kirish ma’lumotlari" onClose={onClose}>
      <div className="space-y-3">
        <CopyRow label="Kirish kodi" value={credentials.accessCode} />
        <CopyRow label="Parol" value={credentials.password} />
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Parol <b>faqat hozir</b> ko‘rinadi. O‘quvchiga hozir bering. Yo‘qotilsa, o‘quvchi kartasidan yangi parol yarating (eskisi ishlamaydi).
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className={secondaryButton} onClick={() => { void copyText(both).then((ok) => { setState(ok ? "ok" : "failed"); window.setTimeout(() => setState("idle"), 2000); }); }}>
            {state === "ok" ? "Nusxalandi" : state === "failed" ? "Qo‘lda belgilang" : "Ikkalasini nusxalash"}
          </button>
          <button type="button" className={primaryButton} onClick={onClose}>Tayyor</button>
        </div>
      </div>
    </Dialog>
  );
}
