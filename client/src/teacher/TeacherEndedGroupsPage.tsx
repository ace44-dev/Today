import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, GraduationCap, Upload, UserX } from "lucide-react";
import { getEndedGroups, markAbsent, minLabel, RESULT_TYPE_LABEL, studentState, TONE_CLASS, type EndedGroup, type GroupResultStudent } from "../services/groupResultsApi";
import { Dialog, EmptyState, inputClass, money, PageHeader, primaryButton, secondaryButton } from "../admin/ui";

export default function TeacherEndedGroupsPage() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState<EndedGroup[] | null>(null);
  const [error, setError] = useState("");
  const [absent, setAbsent] = useState<GroupResultStudent | null>(null);

  const load = useCallback(async () => {
    try { setGroups((await getEndedGroups()).groups); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."); setGroups([]); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const enter = (group: EndedGroup, student: GroupResultStudent) =>
    navigate(`../results?gr=${student.id}&name=${encodeURIComponent(student.studentName)}&group=${encodeURIComponent(group.name)}`, { relative: "path" });

  return (
    <div className="space-y-5">
      <PageHeader icon={<GraduationCap className="h-5 w-5" />} title="Tugatilgan guruhlar"
        description="Guruhingiz tugadi: muddat içida har o‘quvçining sertifikat natijasini kiriting. Imtihon topşirmagan o‘quvçini «Topşirmadi» deb belgilang, menejer tasdiqlasa jarima yozilmaydi. Muddat tugagach natija kiritilmagan yoki minimal darajadan past o‘quvçi uçun jarima yoziladi." />
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {groups === null && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {groups?.length === 0 && <EmptyState icon={<GraduationCap className="h-6 w-6" />} title="Tugatilgan guruh yöq" text="Menejer guruhni tugatganda shu yerda paydo bo‘ladi." />}
      {groups?.map((group) => {
        const open = group.daysLeft >= 0;
        return (
          <section key={group.id} className="rounded-2xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <strong className="block text-lg text-gray-900">{group.name}</strong>
                <small className="text-gray-500">{group.subject} · talab: {minLabel(group)}{group.finePerStudent > 0 ? ` · natija yöq har o‘quvçi uçun jarima ${money(group.finePerStudent)}` : ""}</small>
              </div>
              <span className={`rounded-full px-3 py-1 text-sm font-semibold ${!open ? "bg-gray-100 text-gray-600" : group.daysLeft <= 3 ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
                {!open ? `Muddat tugagan (${group.deadline})` : group.daysLeft === 0 ? "Bugun oxirgi kun" : `${group.daysLeft} kun qoldi · ${group.deadline} gacha`}
              </span>
            </div>
            <ul className="mt-4 divide-y divide-gray-100">
              {group.students.map((student) => {
                const state = studentState(student);
                const canEnter = open && (student.status === "pending" || student.status === "absent_pending" || (student.status === "result" && student.passed === false));
                return (
                  <li key={student.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="min-w-[200px]">
                      <strong className="block text-gray-900">{student.studentName}</strong>
                      <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONE_CLASS[state.tone]}`}>{state.text}</span>
                      {student.status === "fined" && student.fineAmount > 0 && <small className="ml-2 text-red-700">−{money(student.fineAmount)}</small>}
                      {student.rejectNote && student.status === "pending" && <small className="mt-1 block text-red-600">Menejer rad etdi: {student.rejectNote}</small>}
                      {student.result && (
                        <a href={student.result.file.url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs text-green-700 hover:underline">
                          <FileText className="h-3.5 w-3.5" />{RESULT_TYPE_LABEL[student.result.typeId] ?? student.result.typeId} {student.result.score}
                        </a>
                      )}
                    </div>
                    {canEnter && (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => enter(group, student)} className={`${primaryButton} h-9`}><Upload className="h-4 w-4" />{student.status === "result" ? "Yangi natija kiritiş" : "Natija kiritiş"}</button>
                        {student.status === "pending" && <button type="button" onClick={() => setAbsent(student)} className={`${secondaryButton} h-9`}><UserX className="h-4 w-4" />Topşirmadi</button>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {absent && <AbsentDialog student={absent} onClose={() => setAbsent(null)} onDone={() => { setAbsent(null); void load(); }} />}
    </div>
  );
}

function AbsentDialog({ student, onClose, onDone }: { student: GroupResultStudent; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError("");
    try { await markAbsent(student.id, reason); onDone(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bölmadi."); setSaving(false); }
  }
  return (
    <Dialog title={`${student.studentName}: imtihon topşirmadi`} description="Menejer tekşirib tasdiqlaydi. Tasdiqlansa bu o‘quvçi uçun jarima yozilmaydi, rad etilsa natijani kiritişingiz kerak." onClose={onClose} onSubmit={submit}>
      <label className="text-sm font-semibold text-gray-700">Nega topşirmadi
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} required minLength={5} rows={3} className={`${inputClass} mt-1 h-auto py-2`} placeholder="Masalan: oilasi bilan köçib ketdi, imtihonga yozilmadi" />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>Menejerga yuboriş</button>
    </Dialog>
  );
}
