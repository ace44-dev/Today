import PositionSelect from "./PositionSelect";
import FacePhotoField from "./FacePhotoField";
import { toJpeg } from "../lib/faceImage";
import { uploadEmployeeFace } from "../services/hrApi";
import { getUserRole } from "../services/auth";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Plus } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import PhoneInput from "../components/PhoneInput";
import { getMyFilials, type FilialLite } from "../services/filialApi";
import {
  PAY_TYPE_OPTIONS,
  STATUS_OPTIONS,
  createDepartment,
  createEmployee,
  createPosition,
  getEmployee,
  updateEmployee,
  type EmployeeCard,
  type EmployeeInput,
  type HrDepartment,
} from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import ProbationPanel from "./ProbationPanel";
import { Dialog, inputClass, primaryButton, secondaryButton } from "./ui";
import DayInput from "../components/DayInput";

type Tab = "personal" | "work" | "probation";
const TABS: Array<{ key: Tab; label: string }> = [
  { key: "personal", label: "Şaxsiy ma’lumotlar" },
  { key: "work", label: "Iş ma’lumotlari" },
  { key: "probation", label: "Sinov" },
];

type Form = {
  lastName: string; firstName: string; middleName: string; birthDate: string; gender: string;
  passportSeries: string; pinfl: string; phone: string; email: string;
  filialId: string; departmentId: string; positionId: string; hireDate: string; status: string;
  payType: string; payAmount: string; userId: string;
  address: string; emergencyName: string; emergencyPhone: string; education: string; notes: string;
  dismissedAt: string; dismissedReason: string;
};

const EMPTY: Form = {
  lastName: "", firstName: "", middleName: "", birthDate: "", gender: "", passportSeries: "", pinfl: "", phone: "", email: "",
  filialId: "", departmentId: "", positionId: "", hireDate: "", status: "active", payType: "monthly", payAmount: "", userId: "",
  address: "", emergencyName: "", emergencyPhone: "", education: "", notes: "", dismissedAt: "", dismissedReason: "",
};

const fromCard = (card: EmployeeCard): Form => ({
  lastName: card.lastName, firstName: card.firstName, middleName: card.middleName ?? "", birthDate: card.birthDate ?? "",
  gender: card.gender ?? "", passportSeries: card.passportSeries ?? "", pinfl: card.pinfl ?? "", phone: card.phone ?? "",
  email: card.email ?? "", filialId: card.filialId ? String(card.filialId) : "", departmentId: card.departmentId ? String(card.departmentId) : "",
  positionId: card.positionId ? String(card.positionId) : "", hireDate: card.hireDate ?? "", status: card.status, payType: card.payType,
  payAmount: String(card.payAmount ?? 0), userId: card.userId ? String(card.userId) : "", address: card.address ?? "",
  emergencyName: card.emergencyName ?? "", emergencyPhone: card.emergencyPhone ?? "", education: card.education ?? "",
  notes: card.notes ?? "", dismissedAt: card.dismissedAt ?? "", dismissedReason: card.dismissedReason ?? "",
});

const orNull = (value: string) => value.trim() || null;
const idOrNull = (value: string) => (value ? Number(value) : null);

function toInput(form: Form): EmployeeInput {
  return {
    lastName: form.lastName.trim(),
    firstName: form.firstName.trim(),
    middleName: orNull(form.middleName),
    birthDate: orNull(form.birthDate),
    gender: (form.gender || null) as EmployeeInput["gender"],
    passportSeries: orNull(form.passportSeries),
    pinfl: orNull(form.pinfl),
    phone: orNull(form.phone),
    email: orNull(form.email),
    filialId: idOrNull(form.filialId),
    departmentId: idOrNull(form.departmentId),
    positionId: idOrNull(form.positionId),
    hireDate: orNull(form.hireDate),
    status: form.status as EmployeeInput["status"],
    payType: form.payType as EmployeeInput["payType"],
    payAmount: Number(form.payAmount || 0),
    userId: idOrNull(form.userId),
    address: orNull(form.address),
    emergencyName: orNull(form.emergencyName),
    emergencyPhone: orNull(form.emergencyPhone),
    education: orNull(form.education),
    notes: orNull(form.notes),
    dismissedAt: form.status === "dismissed" ? orNull(form.dismissedAt) : null,
    dismissedReason: form.status === "dismissed" ? orNull(form.dismissedReason) : null,
  };
}

function Field({ label, required, children, className = "" }: { label: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-sm font-medium text-gray-700">{label}{required && <span className="text-red-500"> *</span>}</span>
      {children}
    </label>
  );
}

/** Xodim kartasi: yangi qo'shish yoki tahrirlash. Bo'lim/lavozimni shu yerning o'zida qo'shish mumkin. */
export default function EmployeeDialog({ employeeId, structure, onStructureChange, onClose, onSaved, onChanged }: {
  employeeId: number | null;
  structure: HrDepartment[];
  onStructureChange: () => void;
  onClose: () => void;
  onSaved: () => void;
  /** Dialogni yopmasdan ro'yxatni yangilash (masalan sinov holati o'zgarganda). */
  onChanged?: () => void;
}) {
  const [form, setForm] = useState<Form>(EMPTY);
  const canSetPay = getUserRole() === "superadmin";
  const [tab, setTab] = useState<Tab>("personal");
  /** Qo'shish va tahrirlash bir xil oyna: ikkala holatda ham bir xil tablar va maydonlar. */
  const simple = false;
  const [filials, setFilials] = useState<FilialLite[]>([]);
  const [loading, setLoading] = useState(employeeId !== null);
  const [saving, setSaving] = useState(false);
  const [faceFile, setFaceFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState<"" | "department" | "position">("");
  const [newName, setNewName] = useState("");

  useEffect(() => {
    let alive = true;
    void getMyFilials().then((list) => alive && setFilials(list)).catch(() => undefined);
    if (employeeId !== null) {
      getEmployee(employeeId)
        .then((card) => {
          if (!alive) return;
          setForm(fromCard(card));
        })
        .catch((cause) => alive && setError(cause instanceof Error ? cause.message : "Xodim yuklanmadi."))
        .finally(() => alive && setLoading(false));
    }
    return () => { alive = false; };
  }, [employeeId]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

  async function addStructure() {
    const name = newName.trim();
    if (name.length < 2) return;
    setError("");
    try {
      if (adding === "department") {
        const created = await createDepartment(name);
        onStructureChange();
        setForm((current) => ({ ...current, departmentId: String(created.id), positionId: "" }));
      } else if (adding === "position" && form.departmentId) {
        const created = await createPosition(Number(form.departmentId), name);
        onStructureChange();
        set("positionId", String(created.id));
      }
      setAdding("");
      setNewName("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlanmadi.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.lastName.trim() || !form.firstName.trim()) {
      setTab("personal");
      setError("Familiya va ism kiritilişi kerak.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const body = toInput(form);
      if (employeeId === null) {
        const created = await createEmployee(body) as { id: number };
        await uploadFaceAfterCreate(created.id, faceFile);
      }
      else await updateEmployee(employeeId, body);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlanmadi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={employeeId === null ? "Yangi xodim qöşiş" : "Xodim kartasi"} onClose={onClose} onSubmit={submit} wide>
      {!simple && <div className="-mt-2 flex gap-1 border-b border-gray-100" role="tablist">
        {TABS.filter((item) => item.key !== "probation" || employeeId !== null).map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            onClick={() => setTab(item.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold transition ${tab === item.key ? "border-green-600 text-green-700" : "border-transparent text-gray-500 hover:text-gray-800"}`}
          >
            {item.label}
          </button>
        ))}
      </div>}
      <ErrorNote message={error} />
      {loading ? <p className="py-10 text-center text-sm text-gray-500">Yuklanmoqda…</p> : (
        <>
          {(tab === "personal" || simple) && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Familiya" required><input className={inputClass} value={form.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={80} /></Field>
              <Field label="Ism" required><input className={inputClass} value={form.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={80} /></Field>
              {!simple && <Field label="Otasining ismi" className="sm:col-span-2"><input className={inputClass} value={form.middleName} onChange={(e) => set("middleName", e.target.value)} maxLength={80} /></Field>}
              {!simple && <Field label="Tuğilgan sana (kun.oy.yil)"><DayInput min="1930-01-01" className={inputClass} value={form.birthDate} onChange={(iso) => set("birthDate", iso)} /></Field>}
              {!simple && (<Field label="Jinsi">
                <select className={inputClass} value={form.gender} onChange={(e) => set("gender", e.target.value)}>
                  <option value="">Tanlang</option><option value="male">Erkak</option><option value="female">Ayol</option>
                </select>
              </Field>)}
              {!simple && <Field label="Pasport seriyasi"><input className={inputClass} placeholder="AA 1234567" value={form.passportSeries} onChange={(e) => set("passportSeries", e.target.value.toUpperCase())} maxLength={20} /></Field>}
              {!simple && <Field label="PINFL"><input className={inputClass} inputMode="numeric" placeholder="14 ta raqam" value={form.pinfl} onChange={(e) => set("pinfl", e.target.value.replace(/\D/g, "").slice(0, 14))} /></Field>}
              <Field label="Telefon"><PhoneInput className={inputClass} value={form.phone} onChange={(value) => set("phone", value)} /></Field>
              {!simple && <Field label="Email"><input type="email" className={inputClass} value={form.email} onChange={(e) => set("email", e.target.value)} maxLength={255} /></Field>}
            </div>
          )}
          {(tab === "work" || simple) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {employeeId === null && <div className="sm:col-span-2"><FacePhotoField file={faceFile} onChange={setFaceFile} /></div>}
              <Field label="Filial" className="sm:col-span-2">
                <select className={inputClass} value={form.filialId} onChange={(e) => set("filialId", e.target.value)}>
                  <option value="">Markaz (filialsiz)</option>
                  {filials.map((filial) => <option key={filial.id} value={filial.id}>{filial.name}</option>)}
                </select>
              </Field>
              <Field label="Bölim">
                <div className="flex gap-2">
                  <select className={inputClass} value={form.departmentId} onChange={(e) => setForm((c) => ({ ...c, departmentId: e.target.value, positionId: "" }))}>
                    <option value="">Tanlang</option>
                    {structure.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  <button type="button" className={`${secondaryButton} px-3`} aria-label="Yangi bölim" title="Yangi bölim" onClick={() => { setAdding("department"); setNewName(""); }}><Plus size={16} /></button>
                </div>
              </Field>
              <Field label="Lavozim">
                <div className="flex gap-2">
                  <PositionSelect structure={structure} value={form.positionId}
                    onChange={(positionId, departmentId) => setForm((c) => ({ ...c, positionId, departmentId: departmentId || c.departmentId }))} />
                  <button type="button" disabled={!form.departmentId} className={`${secondaryButton} px-3`} aria-label="Yangi lavozim" title="Yangi lavozim" onClick={() => { setAdding("position"); setNewName(""); }}><Plus size={16} /></button>
                </div>
              </Field>
              {adding && (
                <div className="flex items-end gap-2 sm:col-span-2">
                  <Field label={adding === "department" ? "Yangi bölim nomi" : "Yangi lavozim nomi"} className="flex-1">
                    <input className={inputClass} autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={120}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void addStructure(); } }} />
                  </Field>
                  <button type="button" className={primaryButton} onClick={() => void addStructure()}>Qöşiş</button>
                  <button type="button" className={secondaryButton} onClick={() => setAdding("")}>Bekor</button>
                </div>
              )}
              {!simple && <Field label="Iş boşlagan sana"><input type="date" className={inputClass} value={form.hireDate} onChange={(e) => set("hireDate", e.target.value)} /></Field>}
              {!simple && (<Field label="Holat" required>
                <select className={inputClass} value={form.status} onChange={(e) => set("status", e.target.value)}>
                  {STATUS_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                </select>
              </Field>)}
              {!simple && canSetPay && (<Field label="Iş haqi turi">
                <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-gray-200 bg-gray-50 p-1" role="radiogroup" aria-label="Iş haqi turi">
                  {PAY_TYPE_OPTIONS.map((item) => (
                    <button key={item.value} type="button" role="radio" aria-checked={form.payType === item.value} onClick={() => set("payType", item.value)}
                      className={`h-8 rounded-lg text-sm font-semibold transition ${form.payType === item.value ? "bg-green-600 text-white shadow-sm" : "text-gray-600 hover:bg-white"}`}>
                      {item.label}
                    </button>
                  ))}
                </div>
              </Field>)}
              {!simple && !canSetPay && <p className="rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-600 sm:col-span-2">Oylikni faqat Yoshulli belgilaydi. Işga qabulda u Sozlamalardagi lavozim oyligidan olinadi.</p>}
              {!simple && canSetPay && <Field label="Iş haqi (söm)"><MoneyInput className={inputClass} value={form.payAmount} onChange={(e) => set("payAmount", e.target.value)} /></Field>}
              {form.status === "dismissed" && (
                <>
                  <Field label="Böşatilgan sana"><input type="date" className={inputClass} value={form.dismissedAt} onChange={(e) => set("dismissedAt", e.target.value)} /></Field>
                  <Field label="Sabab"><input className={inputClass} value={form.dismissedReason} onChange={(e) => set("dismissedReason", e.target.value)} maxLength={200} /></Field>
                </>
              )}
            </div>
          )}
          {tab === "probation" && employeeId !== null && <ProbationPanel employeeId={employeeId} onChanged={() => onChanged?.()} />}
        </>
      )}
      <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qilış</button>
        <button type="submit" className={primaryButton} disabled={saving || loading}>{saving ? "Saqlanmoqda…" : employeeId === null ? "Qöşiş" : "Saqlaş"}</button>
      </div>
    </Dialog>
  );
}

/** Yangi xodimga yuz rasmini yuklaydi; xato bo'lsa xodim baribir qo'shilgan, xabar beriladi. */
async function uploadFaceAfterCreate(employeeId: number, file: File | null) {
  if (!file) return;
  try { await uploadEmployeeFace(employeeId, [await toJpeg(file)]); }
  catch (e) { window.alert(`Xodim qöşildi, lekin yuz rasmi yuklanmadi: ${(e as Error).message} Kartadagi «Davomat» tabidan qayta yuklang.`); }
}
