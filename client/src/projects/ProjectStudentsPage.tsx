import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Search, Users } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import DayInput from "../components/DayInput";
import { Dialog, EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { getUserRole } from "../services/auth";
import {
  PHASE_LABEL, createProjectStudent, getProjectCandidates, getProjectStudents, getProjectTeachers, getProjects, tashkentToday,
  type Project, type ProjectCandidate, type ProjectStudent,
} from "../services/projectsApi";
import ProjectStudentDialog from "./ProjectStudentDialog";

const PHASE_CLASS = { self: "bg-sky-50 text-sky-700", state: "bg-green-50 text-green-700", finished: "bg-gray-100 text-gray-600", left: "bg-red-50 text-red-700" } as const;

/** Loyiha o'quvchilari: ro'yxat, qo'shish va bitta o'quvchining to'liq hisobi. */
export default function ProjectStudentsPage({ nav }: { nav?: ReactNode } = {}) {
  const role = getUserRole();
  const canManage = role === "manager" || role === "head_manager" || role === "superadmin";
  const [projects, setProjects] = useState<Project[]>([]);
  const [items, setItems] = useState<ProjectStudent[] | null>(null);
  const [projectId, setProjectId] = useState(0);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(() => {
    getProjectStudents({ projectId: projectId || undefined, status: status || undefined, q: q.trim() || undefined })
      .then((rows) => { setItems(rows); setError(""); })
      .catch((err: Error) => setError(err.message));
  }, [projectId, status, q]);
  useEffect(() => { getProjects().then(setProjects).catch(() => undefined); }, []);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  return (
    <div className="space-y-5">
      <PageHeader icon={<Users className="h-5 w-5" />} title="Davlat loyihalari (2+6)"
        description="2+6, UzEdu va Vaucher öquvçilari. Ular oddiy guruh, kassa va qarzdorlik röyxatiga kirmaydi."
        actions={canManage && <button type="button" className={primaryButton} onClick={() => setAdding(true)}><Plus size={16} />Öquvçi qöşiş</button>} />
      {nav}

      <div className="grid gap-2 sm:grid-cols-[1fr_13rem_13rem]">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input className={`${inputClass} pl-9`} placeholder="Ism yoki telefon" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select className={inputClass} value={projectId} onChange={(e) => setProjectId(Number(e.target.value))} aria-label="Loyiha">
          <option value={0}>Hamma loyiha</option>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Holat">
          <option value="">Öqiyotganlar</option>
          <option value="left">Ketganlar</option>
          <option value="all">Hammasi</option>
        </select>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!items && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {items && items.length === 0 && <EmptyState icon={<Users className="h-6 w-6" />} title="Öquvçi yöq" text={canManage ? "«Öquvçi qöşiş» tugmasi bilan loyihaga yozilgan öquvçini kiriting." : "Menejer öquvçini loyihaga qöşgaç şu yerda çiqadi."} />}
      {items && items.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-4 py-3">Öquvçi</th><th className="px-4 py-3">Loyiha</th><th className="px-4 py-3">Öqituvçi</th>
                <th className="px-4 py-3">Hozir</th><th className="px-4 py-3 text-right">Davomat</th>
                <th className="px-4 py-3 text-right">Öquvçi tölamagan</th><th className="px-4 py-3 text-right">Davlatdan kutilmoqda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((s) => {
                const low = s.attendancePct !== null && s.attendancePct < s.minAttendancePct;
                return (
                  <tr key={s.id} className="cursor-pointer hover:bg-gray-50" onClick={() => setOpenId(s.id)}>
                    <td className="px-4 py-3"><b className="text-gray-900">{s.fullName}</b><div className="text-xs text-gray-500">{[s.subject, s.phone].filter(Boolean).join(", ")}</div></td>
                    <td className="px-4 py-3">{s.projectName}<div className="text-xs text-gray-500">{s.startDate.split("-").reverse().join(".")} dan</div></td>
                    <td className="px-4 py-3">{s.teacherName ?? <span className="text-amber-700">Biriktirilmagan</span>}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${PHASE_CLASS[s.phase]}`}>{PHASE_LABEL[s.phase]}</span>
                      {s.periodNo && <div className="mt-1 text-xs text-gray-500">{s.periodNo}-oy / {s.periodsTotal}</div>}
                    </td>
                    <td className={`px-4 py-3 text-right font-semibold ${low ? "text-red-700" : "text-gray-900"}`}>{s.attendancePct === null ? "—" : `${s.attendancePct} %`}</td>
                    <td className={`px-4 py-3 text-right ${s.owedByStudent ? "font-semibold text-red-700" : "text-gray-400"}`}>{s.owedByStudent ? money(s.owedByStudent) : "—"}</td>
                    <td className={`px-4 py-3 text-right ${s.owedByState ? "font-semibold text-amber-700" : "text-gray-400"}`}>{s.owedByState ? money(s.owedByState) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {adding && <AddStudentDialog projects={projects.filter((p) => p.isActive)} onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); load(); setOpenId(id); }} />}
      {openId && <ProjectStudentDialog id={openId} onClose={() => setOpenId(null)} onChanged={load} />}
    </div>
  );
}

const SUBSIDIES = [412_000, 618_000, 824_000];

function AddStudentDialog({ projects, onClose, onSaved }: { projects: Project[]; onClose: () => void; onSaved: (id: number) => void }) {
  const [teachers, setTeachers] = useState<{ id: number; fullName: string }[]>([]);
  const first = projects[0];
  const [form, setForm] = useState({
    projectId: first?.id ?? 0, fullName: "", phone: "", birthDate: "", subject: "", teacherUserId: 0,
    startDate: tashkentToday(), coursePrice: "", stateMonthly: String(first?.stateMonthlyDefault ?? 412000), note: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  /** "center": markazda oddiy kursda o'qiyotgan o'quvchini o'tkazish; "new": loyihaga to'g'ridan-to'g'ri kelgan. */
  const [mode, setMode] = useState<"center" | "new">("center");
  const [linked, setLinked] = useState<ProjectCandidate | null>(null);
  useEffect(() => { getProjectTeachers().then(setTeachers).catch(() => undefined); }, []);
  const project = projects.find((p) => p.id === form.projectId);
  const pick = (c: ProjectCandidate | null) => {
    setLinked(c);
    if (c) setForm((f) => ({
      ...f, fullName: c.fullName, phone: c.phone ?? "", birthDate: c.birthDate ?? "", subject: c.subject ?? "",
      teacherUserId: c.teacherUserId ?? 0, coursePrice: String(c.fee || ""), startDate: f.startDate < c.joinedAt ? c.joinedAt : f.startDate,
    }));
  };
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const price = Number(form.coursePrice) || 0, subsidy = Number(form.stateMonthly) || 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!project) return setError("Loyihani tanlang.");
    if (mode === "center" && !linked) return setError("Markazdagi öquvçini qidirib tanlang.");
    setSaving(true); setError("");
    try {
      const res = await createProjectStudent({
        projectId: project.id, fullName: form.fullName, phone: form.phone || undefined, birthDate: form.birthDate || undefined,
        subject: form.subject || undefined, teacherUserId: form.teacherUserId || null, startDate: form.startDate,
        coursePrice: price, stateMonthly: subsidy, note: form.note || undefined,
        ...(mode === "center" && linked ? { studentId: linked.studentId, groupId: linked.groupId } : {}),
      });
      onSaved(res.id);
    } catch (err) { setError((err as Error).message); setSaving(false); }
  };

  return (
    <Dialog title="Loyihaga öquvçi qöşiş" description="Öquvçi şu kundan boşlab loyiha hisobiga tuşadi." onClose={onClose} onSubmit={submit} wide>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Öquvçi kim">
        {([["center", "Markazda öqiyotgan öquvçi"], ["new", "Yangi öquvçi"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="radio" aria-checked={mode === key} onClick={() => { setMode(key); if (key === "new") setLinked(null); }}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors ${mode === key ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>
      {mode === "center" && <CandidatePicker picked={linked} onPick={pick} />}
      {(mode === "new" || linked) && <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700">Loyiha
          <select className={`${inputClass} mt-1`} value={form.projectId} onChange={(e) => {
            const p = projects.find((x) => x.id === Number(e.target.value));
            setForm((f) => ({ ...f, projectId: Number(e.target.value), stateMonthly: String(p?.stateMonthlyDefault ?? f.stateMonthly) }));
          }}>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">{linked ? "Loyihaga ötgan kuni" : "Boşlagan kuni"}
          <DayInput required className={`${inputClass} mt-1`} value={form.startDate} min={linked?.joinedAt} max={tashkentToday()} onChange={(iso) => setForm((f) => ({ ...f, startDate: iso }))} />
        </label>
        <label className="text-sm font-medium text-gray-700 sm:col-span-2">Familiya, ism, otasining ismi
          <input required minLength={3} className={`${inputClass} mt-1`} value={form.fullName} onChange={set("fullName")} />
        </label>
        <label className="text-sm font-medium text-gray-700">Telefon
          <input className={`${inputClass} mt-1`} value={form.phone} onChange={set("phone")} placeholder="+998" />
        </label>
        <label className="text-sm font-medium text-gray-700">Tug‘ilgan kuni
          <DayInput min="1940-01-01" max={tashkentToday()} className={`${inputClass} mt-1`} value={form.birthDate} onChange={(iso) => setForm((f) => ({ ...f, birthDate: iso }))} />
        </label>
        <label className="text-sm font-medium text-gray-700">Fan
          <input className={`${inputClass} mt-1`} value={form.subject} onChange={set("subject")} placeholder="Ingliz tili" />
        </label>
        <label className="text-sm font-medium text-gray-700">Öqituvçi
          <select className={`${inputClass} mt-1`} value={form.teacherUserId} onChange={(e) => setForm((f) => ({ ...f, teacherUserId: Number(e.target.value) }))}>
            <option value={0}>Keyin biriktiraman</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Kursning bir oylik narxi
          <MoneyInput required className={`${inputClass} mt-1`} value={form.coursePrice} onChange={set("coursePrice")} min={1000} />
        </label>
        <div className="text-sm font-medium text-gray-700">Davlat bir oyga tölaydi
          <div className="mt-1 flex flex-wrap gap-1.5">
            {SUBSIDIES.map((v) => (
              <button key={v} type="button" onClick={() => setForm((f) => ({ ...f, stateMonthly: String(v) }))}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${subsidy === v ? "border-green-600 bg-green-50 text-green-700" : "border-gray-200 text-gray-600"}`}>{money(v)}</button>
            ))}
          </div>
          <MoneyInput className={`${inputClass} mt-1.5`} value={form.stateMonthly} onChange={set("stateMonthly")} min={0} />
        </div>
      </div>
      {project && price > 0 && (
        <div className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700">
          {project.selfMonths > 0 && <p>Öquvçi birinçi {project.selfMonths} oyga özi tölaydi: <b>{money(price * project.selfMonths)}</b> (oy kunlariga bölinmaydi).</p>}
          <p>Keyingi {project.stateMonths} oy davlat tölaydi: oyiga {money(Math.min(price, subsidy))} gaça, davomat {project.minAttendancePct} % dan past bölsa tölamaydi.</p>
          {price > subsidy && <p className="mt-1 font-semibold text-amber-800">Kurs narxi subsidiyadan qimmat: öquvçi har oy farqni özi tölaydi, {money(price - subsidy)}.</p>}
        </div>
      )}
      {linked && (
        <p className="rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          Öquvçi «{linked.groupName}» guruhida öqişni davom ettiradi. Şu oy oddiy kurs böyiça qoladi, keyingi oylardan oddiy tölov hisoblanmaydi: pulni loyiha hisoblaydi.
        </p>
      )}
      <label className="block text-sm font-medium text-gray-700">Izoh
        <input className={`${inputClass} mt-1`} value={form.note} onChange={set("note")} />
      </label>
      </>}
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : "Qöşiş"}</button>
      </div>
    </Dialog>
  );
}

/** Markazda oddiy kursda o'qiyotgan o'quvchini ism yoki telefon bo'yicha qidirib tanlash (har guruhi alohida). */
function CandidatePicker({ picked, onPick }: { picked: ProjectCandidate | null; onPick: (c: ProjectCandidate | null) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ProjectCandidate[] | null>(null);
  useEffect(() => {
    if (picked || q.trim().length < 2) { setItems(null); return; }
    const timer = window.setTimeout(() => { getProjectCandidates(q).then(setItems).catch(() => setItems([])); }, 300);
    return () => window.clearTimeout(timer);
  }, [q, picked]);
  if (picked) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-green-200 bg-green-50/60 px-4 py-3">
        <span className="min-w-0 flex-1"><b className="block text-sm text-gray-900">{picked.fullName}</b>
          <span className="text-xs text-gray-600">{[picked.groupName, picked.phone, `${picked.joinedAt.split("-").reverse().join(".")} dan guruhda`].filter(Boolean).join(" · ")}</span></span>
        <button type="button" className={secondaryButton} onClick={() => { onPick(null); setQ(""); }}>Boşqasini tanlaş</button>
      </div>
    );
  }
  return (
    <div>
      <label className="relative block">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input autoFocus className={`${inputClass} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Öquvçi ismi yoki telefoni" aria-label="Markazdagi öquvçini qidiriş" />
      </label>
      {items && (
        <ul className="mt-2 max-h-56 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
          {items.length === 0 && <li className="px-3 py-4 text-center text-sm text-gray-500">Topilmadi. Öquvçi oddiy guruhda bölişi kerak (loyihaga ötmagan).</li>}
          {items.map((c) => (
            <li key={`${c.studentId}:${c.groupId}`}>
              <button type="button" onClick={() => onPick(c)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50">
                <span className="min-w-0 flex-1"><b className="block text-sm text-gray-900">{c.fullName}</b>
                  <span className="text-xs text-gray-500">{[c.groupName, c.phone].filter(Boolean).join(" · ")}</span></span>
                <span className="text-xs font-semibold text-gray-600">{money(c.fee)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
