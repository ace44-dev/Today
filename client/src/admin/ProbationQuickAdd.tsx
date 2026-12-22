import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import MoneyInput from "../components/MoneyInput";
import PhoneInput from "../components/PhoneInput";
import { getMyFilials, type FilialLite } from "../services/filialApi";
import { createEmployee, startProbation, type HrDepartment } from "../services/hrApi";
import { hrPath } from "../services/subdomains";
import { ErrorNote } from "./studentUi";
import { Dialog, inputClass, primaryButton, secondaryButton } from "./ui";

function Field({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}</span>
      {children}
    </label>
  );
}

/**
 * Sinovdagi xodimni tez qöşiş: ism, telefon, bölim va lavozim yetarli. Xodim kartasi «Sinov muddati» holatida ochiladi
 * va sinov darrov boşlanadi (kun va kunlik pul bö‘sh qoldirilsa Sozlamalardan olinadi). Qolgan ma’lumotni kartadan to‘ldirasiz.
 */
export default function ProbationQuickAdd({ structure, onClose }: { structure: HrDepartment[]; onClose: () => void }) {
  const navigate = useNavigate();
  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [filialId, setFilialId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [positionId, setPositionId] = useState("");
  const [days, setDays] = useState("");
  const [dailyPay, setDailyPay] = useState("");
  const [filials, setFilials] = useState<FilialLite[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void getMyFilials().then((list) => alive && setFilials(list)).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  const positions = structure.find((d) => String(d.id) === departmentId)?.positions ?? [];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    let createdId: number | null = null;
    try {
      const created = await createEmployee({
        lastName: lastName.trim(), firstName: firstName.trim(), phone: phone.trim().length > 4 ? phone.trim() : null,
        filialId: filialId ? Number(filialId) : null, departmentId: departmentId ? Number(departmentId) : null,
        positionId: positionId ? Number(positionId) : null, status: "probation", payType: "monthly", payAmount: 0,
        hireDate: new Date().toISOString().slice(0, 10),
      });
      createdId = (created as { id: number }).id;
      await startProbation(createdId, { days: days ? Number(days) : undefined, dailyPay: dailyPay ? Number(dailyPay) : undefined });
      navigate(hrPath(`/employees/${createdId}`));
    } catch (err) {
      setBusy(false);
      // Xodim yaratilgan, faqat sinov boşlanmagan: kartaga olib borib, «Sinov» tabidan boşlashni aytamiz.
      if (createdId !== null) { navigate(hrPath(`/employees/${createdId}`)); return; }
      setError((err as Error).message);
    }
  };

  return (
    <Dialog title="Sinovdagi xodim qöşiş" description="Xodim kartasi yaratiladi va sinov muddati darrov boşlanadi." onClose={onClose} onSubmit={(e) => void submit(e)}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Familiya"><input className={inputClass} value={lastName} onChange={(e) => setLastName(e.target.value)} required /></Field>
        <Field label="Ism"><input className={inputClass} value={firstName} onChange={(e) => setFirstName(e.target.value)} required /></Field>
        <Field label="Telefon"><PhoneInput className={inputClass} value={phone} onChange={setPhone} /></Field>
        <Field label="Filial">
          <select className={inputClass} value={filialId} onChange={(e) => setFilialId(e.target.value)}>
            <option value="">Markaz (filialsiz)</option>
            {filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </Field>
        <Field label="Bölim">
          <select className={inputClass} value={departmentId} onChange={(e) => { setDepartmentId(e.target.value); setPositionId(""); }} required>
            <option value="">Tanlang</option>
            {structure.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </Field>
        <Field label="Lavozim">
          <select className={inputClass} value={positionId} onChange={(e) => setPositionId(e.target.value)} disabled={!departmentId} required>
            <option value="">Tanlang</option>
            {positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Sinov kunlari"><input type="number" min={1} max={60} className={inputClass} value={days} onChange={(e) => setDays(e.target.value)} placeholder="Sozlamadan" /></Field>
        <Field label="Kunlik pul (söm)"><MoneyInput className={inputClass} value={dailyPay} onChange={(e) => setDailyPay(e.target.value)} placeholder="Sozlamadan" /></Field>
      </div>
      <ErrorNote message={error} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={busy || !lastName.trim() || !firstName.trim() || !departmentId || !positionId}>{busy ? "Qöşilmoqda…" : "Sinovni boşlaş"}</button>
      </div>
    </Dialog>
  );
}
