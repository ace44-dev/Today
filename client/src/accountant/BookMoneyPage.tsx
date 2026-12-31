import { useState } from "react";
import { BookOpen, Check, X } from "lucide-react";

import { ErrorNote } from "../admin/studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { PAY_STATUS_LABEL, decideBookPayment, useIncomingBookPayments } from "../bookflow/incoming";
import type { Payment } from "../bookflow/types";

const BADGE = { pending: "bg-amber-50 text-amber-700", confirmed: "bg-green-50 text-green-700", rejected: "bg-red-50 text-red-700" } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Moliyachi va bosh moliyachi: filial bergan kitob pulini "Oldim" / "Olmadim" qiladi. Qarz faqat "Oldim" dan keyin kamayadi. */
export default function BookMoneyPage() {
  const { items, error, reload } = useIncomingBookPayments();
  const [actionError, setActionError] = useState("");
  const [rejecting, setRejecting] = useState<Payment | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState("");

  async function decide(item: Payment, accept: boolean, note = "") {
    setBusy(item.id);
    const failed = await decideBookPayment(item.id, accept, note);
    setBusy("");
    setActionError(failed ?? "");
    if (!failed) { setRejecting(null); setReason(""); await reload(); }
  }

  const pending = (items ?? []).filter((item) => item.status === "pending");
  const done = (items ?? []).filter((item) => item.status !== "pending");
  const waiting = pending.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div>
      <PageHeader icon={<BookOpen size={20} />} title="Kitob puli"
        description="Filial kitob sotib yiğgan pulni sizga bersa, şu yerda körinadi. Pulni qölingizga olgandan keyin «Oldim» ni bosing." />
      {(error || actionError) && <ErrorNote message={error || actionError} />}

      <section className="mb-6 mt-5">
        <h2 className="mb-2 text-base font-bold text-gray-900">Tasdiq kutayotgan {pending.length > 0 && <span className="text-amber-700">· {money(waiting)}</span>}</h2>
        <div className="rounded-2xl border border-gray-200 bg-white">
          {items === null ? <p className="p-6 text-sm text-gray-500">Yuklanmoqda…</p>
            : pending.length === 0 ? <EmptyState icon={<Check size={22} />} title="Kutayotgan pul yöq" text="Filial pul berganda şu yerda «Oldim» tugmasi çiqadi." />
            : (
              <ul className="divide-y divide-gray-100">
                {pending.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <b className="w-36 text-base tabular-nums text-gray-900">{money(item.amount)}</b>
                    <span className="min-w-0 flex-1 text-gray-600">
                      <b className="text-gray-900">{item.branchName ?? item.branchId}</b> · {item.by ?? "Filial"} · {day(item.paidOn)}{item.note ? ` · «${item.note}»` : ""}
                    </span>
                    <button type="button" className={secondaryButton} disabled={busy === item.id} onClick={() => { setRejecting(item); setReason(""); }}><X size={15} /> Olmadim</button>
                    <button type="button" className={primaryButton} disabled={busy === item.id} onClick={() => decide(item, true)}><Check size={15} /> Oldim</button>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </section>

      {done.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-base font-bold text-gray-900">Tarix</h2>
          <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
            {done.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
                <b className="w-36 tabular-nums text-gray-900">{money(item.amount)}</b>
                <span className="min-w-0 flex-1 text-gray-600">{item.branchName ?? item.branchId} · {day(item.paidOn)}{item.status === "rejected" && item.rejectNote ? ` · sabab: «${item.rejectNote}»` : ""}</span>
                <Badge className={BADGE[item.status ?? "confirmed"]}>{PAY_STATUS_LABEL[item.status ?? "confirmed"]}</Badge>
              </li>
            ))}
          </ul>
        </section>
      )}

      {rejecting && (
        <Dialog title="Pulni olmadim" description={`${rejecting.branchName ?? rejecting.branchId} · ${money(rejecting.amount)}. Filialga sababi yuboriladi, qarz kamaymaydi.`}
          onClose={() => setRejecting(null)} onSubmit={(event) => { event.preventDefault(); void decide(rejecting, false, reason); }}>
          <label className="block text-sm font-semibold text-gray-700">Sababi
            <input className={`${inputClass} mt-1`} required maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Masalan, pul kam keldi" />
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryButton} onClick={() => setRejecting(null)}>Bekor qiliş</button>
            <button type="submit" className={primaryButton} disabled={!reason.trim() || busy === rejecting.id}>Yuboriş</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
