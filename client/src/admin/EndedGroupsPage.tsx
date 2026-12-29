import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, FileText, GraduationCap, Save, X } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import { getUserRole } from "../services/auth";
import {
  confirmAbsent, getEndedGroups, getResultRules, minLabel, RESULT_TYPE_LABEL, saveResultRule, studentState, TONE_CLASS,
  type EndedGroup, type GroupResultStudent, type ResultRule,
} from "../services/groupResultsApi";
import { Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "./ui";

const deadlineText = (group: EndedGroup) =>
  group.daysLeft > 0 ? `${group.daysLeft} kun qoldi (${group.deadline} gacha)`
    : group.daysLeft === 0 ? `Bugun oxirgi kun (${group.deadline})`
      : `Muddat tugagan (${group.deadline})`;

export default function EndedGroupsPage() {
  const role = getUserRole();
  const isOwner = role === "superadmin";
  const [tab, setTab] = useState<"groups" | "rules">("groups");
  return (
    <div className="space-y-5">
      <PageHeader
        icon={<GraduationCap className="h-5 w-5" />}
        title="Tugatilgan guruhlar"
        description="Guruh tugagach o‘qituvçi muddat içida har o‘quvçining sertifikat natijasini kiritadi. Natija kiritilmagan yoki minimal darajadan past o‘quvçi uçun o‘qituvçiga jarima yoziladi. «Topşirmadi» belgisini menejer tasdiqlaydi."
      />
      {isOwner && (
        <div className="flex gap-2">
          <button type="button" onClick={() => setTab("groups")} className={tab === "groups" ? primaryButton : secondaryButton}>Guruhlar</button>
          <button type="button" onClick={() => setTab("rules")} className={tab === "rules" ? primaryButton : secondaryButton}>Fanlar böyiça qoidalar</button>
        </div>
      )}
      {tab === "rules" && isOwner ? <RulesTab /> : <GroupsTab canConfirm={role === "superadmin" || role === "manager" || role === "head_manager"} />}
    </div>
  );
}

function GroupsTab({ canConfirm }: { canConfirm: boolean }) {
  const [groups, setGroups] = useState<EndedGroup[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<GroupResultStudent | null>(null);

  const load = useCallback(async () => {
    try { setGroups((await getEndedGroups()).groups); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); setGroups([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function approve(student: GroupResultStudent) {
    try { await confirmAbsent(student.id, true); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Tasdiqlab bölmadi."); }
  }

  if (!groups) return <p className="text-sm text-gray-500">Yuklanmoqda…</p>;
  return (
    <div className="space-y-3">
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {groups.length === 0 && (
        <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="Tugatilgan guruh yöq"
          text="Guruh kursni tugatganda menejer uni «Tugatiş» tugmasi bilan yopadi. Şunda guruh şu yerga tuşadi va öqituvçiga natija kiritiş muddati beriladi." />
      )}
      {groups.map((group) => {
        const open = openId === group.id;
        const waiting = group.summary.absentPending;
        return (
          <section key={group.id} className="rounded-2xl border border-gray-200 bg-white">
            <button type="button" onClick={() => setOpenId(open ? null : group.id)} className="flex w-full flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 text-left">
              <div className="min-w-[200px] flex-1">
                <strong className="block text-gray-900">{group.name}</strong>
                <small className="text-gray-500">{group.subject} · {group.teacherName ?? "o‘qituvçi yöq"}{group.filialName ? ` · ${group.filialName}` : ""}</small>
              </div>
              <div className="text-sm">
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${group.daysLeft < 0 ? "bg-gray-100 text-gray-600" : group.daysLeft <= 3 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>{deadlineText(group)}</span>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-gray-600">
                <span>Natija: <b className="text-green-700">{group.summary.passed}</b> / {group.summary.total}</span>
                {group.summary.below > 0 && <span>Minimaldan past: <b className="text-amber-700">{group.summary.below}</b></span>}
                {group.summary.pending > 0 && <span>Kutilmoqda: <b>{group.summary.pending}</b></span>}
                {waiting > 0 && <span className="font-semibold text-blue-700">Tasdiqlaş kerak: {waiting}</span>}
                {group.summary.fined > 0 && <span className="text-red-700">Jarima: {group.summary.fined}</span>}
              </div>
            </button>
            {open && (
              <div className="border-t border-gray-100 px-5 py-4">
                <p className="mb-3 text-xs text-gray-500">
                  Talab: {minLabel(group)}. Natija yöq yoki past o‘quvçi uçun jarima: {group.finePerStudent > 0 ? money(group.finePerStudent) : "belgilanmagan"}.
                  {group.endedByName ? ` Tugatgan: ${group.endedByName}.` : ""}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead><tr className="text-left text-xs text-gray-500"><th className="py-2 pr-3">O‘quvçi</th><th className="py-2 pr-3">Holat</th><th className="py-2 pr-3">Natija</th><th className="py-2" /></tr></thead>
                    <tbody className="divide-y divide-gray-100">
                      {group.students.map((student) => {
                        const state = studentState(student);
                        return (
                          <tr key={student.id}>
                            <td className="py-2.5 pr-3 font-medium text-gray-900">{student.studentName}</td>
                            <td className="py-2.5 pr-3">
                              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TONE_CLASS[state.tone]}`}>{state.text}</span>
                              {student.status === "fined" && student.fineAmount > 0 && <small className="ml-2 text-red-700">−{money(student.fineAmount)}</small>}
                              {student.absentReason && student.status !== "result" && <small className="mt-1 block text-gray-500">Sabab: {student.absentReason}</small>}
                              {student.rejectNote && student.status === "pending" && <small className="mt-1 block text-red-600">Rad etilgan: {student.rejectNote}</small>}
                            </td>
                            <td className="py-2.5 pr-3 text-gray-700">
                              {student.result ? (
                                <a href={student.result.file.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-green-700 hover:underline">
                                  <FileText className="h-4 w-4" />{RESULT_TYPE_LABEL[student.result.typeId] ?? student.result.typeId} {student.result.score} · №{student.result.certificateNo}
                                </a>
                              ) : "—"}
                            </td>
                            <td className="py-2.5 text-right">
                              {canConfirm && student.status === "absent_pending" && (
                                <div className="flex justify-end gap-2">
                                  <button type="button" onClick={() => void approve(student)} className={`${primaryButton} h-9`}><Check className="h-4 w-4" />Topşirmagan, tasdiqlayman</button>
                                  <button type="button" onClick={() => setRejecting(student)} className={`${secondaryButton} h-9`}><X className="h-4 w-4" />Rad etiş</button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        );
      })}
      {rejecting && <RejectDialog student={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); void load(); }} />}
    </div>
  );
}

function RejectDialog({ student, onClose, onDone }: { student: GroupResultStudent; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try { await confirmAbsent(student.id, false, note); onDone(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bölmadi."); setSaving(false); }
  }
  return (
    <Dialog title={`Rad etiş: ${student.studentName}`} description="O‘qituvçi muddat içida natijani kiritişi kerak bo‘ladi, aks holda jarima yoziladi." onClose={onClose} onSubmit={submit}>
      <label className="text-sm font-semibold text-gray-700">Nega rad etyapsiz
        <textarea value={note} onChange={(e) => setNote(e.target.value)} required minLength={3} rows={3} className={`${inputClass} mt-1 h-auto py-2`} placeholder="Masalan: o‘quvçi imtihonga kirgan, natija bor" />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>Rad etiş</button>
    </Dialog>
  );
}

function RulesTab() {
  const [rules, setRules] = useState<ResultRule[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getResultRules().then(setRules).catch((cause) => { setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); setRules([]); }); }, []);
  if (!rules) return <p className="text-sm text-gray-500">Yuklanmoqda…</p>;
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">Har fan uçun: guruh tugagandan keyin natija kiritiş uçun neça kun beriladi, qaysi sertifikat va daraja «natija» hisoblanadi, va natija yöq har o‘quvçi uçun o‘qituvçidan qança jarima ayiriladi.</p>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {rules.length === 0 && <p className="text-sm text-gray-500">Hali guruh yöq: fanlar guruhlardan olinadi.</p>}
      {rules.map((rule) => <RuleRow key={rule.subject} rule={rule} />)}
    </div>
  );
}

function RuleRow({ rule }: { rule: ResultRule }) {
  const [days, setDays] = useState(String(rule.deadlineDays));
  const [minType, setMinType] = useState(rule.minType ?? "");
  const [minLevel, setMinLevel] = useState(rule.minLevel ?? "");
  const [fine, setFine] = useState(String(rule.finePerStudent));
  const [state, setState] = useState<"" | "saving" | "saved">("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setState("saving"); setError("");
    try {
      await saveResultRule(rule.subject, { deadlineDays: Number(days), minType: minType || null, minLevel: minType ? minLevel.trim() || null : null, finePerStudent: Number(fine || 0) });
      setState("saved");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bölmadi."); setState(""); }
  }
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 md:grid-cols-[1.2fr_0.8fr_1fr_0.8fr_1fr_auto] md:items-end">
      <div><strong className="block text-gray-900">{rule.subject}</strong><small className="text-gray-500">{rule.updatedAt ? "Saqlangan" : "Hali sozlanmagan (30 kun, jarimasiz)"}</small></div>
      <label className="text-xs font-semibold text-gray-600">Muddat (kun)
        <input type="number" min={1} max={365} value={days} onChange={(e) => { setDays(e.target.value); setState(""); }} className={`${inputClass} mt-1`} required />
      </label>
      <label className="text-xs font-semibold text-gray-600">Qaysi sertifikat hisoblanadi
        <select value={minType} onChange={(e) => { setMinType(e.target.value); setState(""); }} className={`${inputClass} mt-1`}>
          <option value="">Istalgan sertifikat</option>
          {Object.entries(RESULT_TYPE_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label className="text-xs font-semibold text-gray-600">Minimal daraja
        <input value={minLevel} disabled={!minType} onChange={(e) => { setMinLevel(e.target.value); setState(""); }} placeholder={minType === "ielts" ? "6.0" : "B1"} className={`${inputClass} mt-1`} />
      </label>
      <label className="text-xs font-semibold text-gray-600">Jarima (har o‘quvçi)
        <MoneyInput min={0} value={fine} onChange={(e) => { setFine(e.target.value); setState(""); }} className={`${inputClass} mt-1`} />
      </label>
      <div className="flex flex-col items-end gap-1">
        <button type="submit" disabled={state === "saving"} className={`${primaryButton} h-10`}><Save className="h-4 w-4" />{state === "saved" ? "Saqlandi" : "Saqlaş"}</button>
        {error && <small className="text-red-600">{error}</small>}
      </div>
    </form>
  );
}
