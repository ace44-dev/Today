import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Plus, Settings2 } from "lucide-react";
import MoneyInput from "../components/MoneyInput";
import { Dialog, PageHeader, inputClass, money, primaryButton, secondaryButton } from "../admin/ui";
import { createProject, getProjects, updateProject, type Project, type ProjectInput } from "../services/projectsApi";

const EMPTY: ProjectInput = { name: "", kind: "other", selfMonths: 0, stateMonths: 6, stateMonthlyDefault: 412000, deductionPct: 10.5, teacherPct: 30, minAttendancePct: 70, isActive: true };
const KIND_LABEL = { "2+6": "2+6", uzedu: "UzEdu", voucher: "Vaucher", other: "Boşqa" } as const;

/** Loyiha shartlari: faqat Yoshulli o'zgartiradi (pul sozlamalari). */
export default function ProjectSettingsPage({ nav }: { nav?: ReactNode } = {}) {
  const [items, setItems] = useState<Project[]>([]);
  const [edit, setEdit] = useState<Project | "new" | null>(null);
  const load = () => getProjects().then(setItems).catch(() => undefined);
  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-5">
      <PageHeader icon={<Settings2 className="h-5 w-5" />} title="Loyiha şartlari"
        description="Necha oy öquvçi, necha oy davlat tölaydi, bank ayirmasi, öqituvçi foizi va davomat çegarasi."
        actions={<button type="button" className={primaryButton} onClick={() => setEdit("new")}><Plus size={16} />Yangi loyiha</button>} />
      {nav}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((p) => (
          <article key={p.id} className={`rounded-2xl border border-gray-200 bg-white p-4 ${p.isActive ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-lg font-bold text-gray-900">{p.name}</h3>
              <button type="button" className={secondaryButton} onClick={() => setEdit(p)}>Özgartiriş</button>
            </div>
            <dl className="mt-3 space-y-1 text-sm text-gray-700">
              <div>Öquvçi özi tölaydi: <b>{p.selfMonths} oy</b></div>
              <div>Davlat tölaydi: <b>{p.stateMonths} oy</b>, odatda {money(p.stateMonthlyDefault)}</div>
              <div>Bank ayirmasi: <b>{p.deductionPct} %</b></div>
              <div>Öqituvçi ulushi: <b>{p.teacherPct} %</b> sof puldan</div>
              <div>Davomat çegarasi: <b>{p.minAttendancePct} %</b></div>
              {!p.isActive && <div className="font-semibold text-red-700">Yopilgan: yangi öquvçi qöşilmaydi</div>}
            </dl>
          </article>
        ))}
      </div>
      {edit && <ProjectDialog project={edit === "new" ? null : edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
    </div>
  );
}

function ProjectDialog({ project, onClose, onSaved }: { project: Project | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<ProjectInput>(() => { if (!project) return EMPTY; const { id: _id, ...rest } = project; void _id; return rest; });
  const [error, setError] = useState("");
  const num = (key: keyof ProjectInput) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: Number(e.target.value) }));
  const submit = (event: FormEvent) => {
    event.preventDefault(); setError("");
    (project ? updateProject(project.id, form) : createProject(form)).then(onSaved).catch((err: Error) => setError(err.message));
  };
  return (
    <Dialog title={project ? project.name : "Yangi loyiha"} description="Özgarişlar hali tölanmagan oylarga ham ta’sir qiladi; bank ayirmasi esa har tölovda saqlanib qoladi." onClose={onClose} onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-gray-700">Nomi<input required className={`${inputClass} mt-1`} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
        <label className="text-sm font-medium text-gray-700">Turi
          <select className={`${inputClass} mt-1`} value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as ProjectInput["kind"] }))}>
            {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Öquvçi özi tölaydigan oylar<input type="number" min={0} max={12} required className={`${inputClass} mt-1`} value={form.selfMonths} onChange={num("selfMonths")} /></label>
        <label className="text-sm font-medium text-gray-700">Davlat tölaydigan oylar<input type="number" min={1} max={24} required className={`${inputClass} mt-1`} value={form.stateMonths} onChange={num("stateMonths")} /></label>
        <label className="text-sm font-medium text-gray-700 sm:col-span-2">Davlat odatda bir oyga tölaydi<MoneyInput className={`${inputClass} mt-1`} value={form.stateMonthlyDefault} onChange={num("stateMonthlyDefault")} min={0} /></label>
        <label className="text-sm font-medium text-gray-700">Bank ayirmasi, %<input type="number" step="0.1" min={0} max={50} required className={`${inputClass} mt-1`} value={form.deductionPct} onChange={num("deductionPct")} /></label>
        <label className="text-sm font-medium text-gray-700">Öqituvçi ulushi, %<input type="number" step="0.5" min={0} max={90} required className={`${inputClass} mt-1`} value={form.teacherPct} onChange={num("teacherPct")} /></label>
        <label className="text-sm font-medium text-gray-700">Davomat çegarasi, %<input type="number" min={0} max={100} required className={`${inputClass} mt-1`} value={form.minAttendancePct} onChange={num("minAttendancePct")} /></label>
        <label className="flex items-center gap-2 self-end text-sm font-medium text-gray-700"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />Faol (yangi öquvçi qöşsa böladi)</label>
      </div>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qiliş</button>
        <button type="submit" className={primaryButton}>Saqlaş</button>
      </div>
    </Dialog>
  );
}
