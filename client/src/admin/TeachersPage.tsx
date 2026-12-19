import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpenCheck, CalendarPlus, CircleAlert, GraduationCap, LoaderCircle, Plus, RefreshCw, UserPlus, Users } from 'lucide-react';
import {
  createLessonPlan,
  createSchoolGroup,
  createSchoolStudent,
  createSchoolTeacher,
  getSchoolSetup,
  type SchoolSetupData,
} from '../services/schoolApi';
import type { TeacherScheduleSlot } from '../services/teacherApi';
import './school-manager.css';

const WEEKDAYS = ['Duşanba', 'Seşanba', 'Çorşanba', 'Payşanba', 'Juma', 'Şanba', 'Yakşanba'];
const EMPTY_SLOT: TeacherScheduleSlot = { day_of_week: 1, start_time: '09:00', end_time: '10:30' };

export default function TeachersPage() {
  const [data, setData] = useState<SchoolSetupData>({ teachers: [], filials: [], groups: [], lessonPlans: [], completedIntakes: [] });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [teacher, setTeacher] = useState({ full_name: '', email: '', password: '' });
  const [group, setGroup] = useState({ name: '', teacher_id: '', filial_id: '' });
  const [schedule, setSchedule] = useState<TeacherScheduleSlot[]>([{ ...EMPTY_SLOT }]);
  const [student, setStudent] = useState({ group_id: '', intake_id: '', full_name: '', grade: '', admission_level: '' });
  const [plan, setPlan] = useState({ group_id: '', lesson_date: '', topic: '' });

  const refresh = useCallback(async () => {
    try {
      const setup = await getSchoolSetup();
      setData(setup);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Roziy maktabi ma’lumotlarini yuklab bölmadi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function handleTeacherSubmit(event: FormEvent) {
    event.preventDefault(); setSaving('teacher'); setError(''); setNotice('');
    try {
      await createSchoolTeacher(teacher);
      setTeacher({ full_name: '', email: '', password: '' });
      setNotice('Öqituvçi hisobi yaratildi. U email va parol bilan tizimga kirişi mumkin.');
      await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Öqituvçi hisobini yaratib bölmadi.'); }
    finally { setSaving(''); }
  }

  async function handleGroupSubmit(event: FormEvent) {
    event.preventDefault(); setSaving('group'); setError(''); setNotice('');
    try {
      await createSchoolGroup({ name: group.name, teacher_id: Number(group.teacher_id), filial_id: Number(group.filial_id), schedule });
      setGroup({ name: '', teacher_id: '', filial_id: group.filial_id }); setSchedule([{ ...EMPTY_SLOT }]);
      setNotice('Guruh öqituvçiga biriktirildi.'); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Guruh yaratilmadi.'); }
    finally { setSaving(''); }
  }

  async function handleStudentSubmit(event: FormEvent) {
    event.preventDefault(); setSaving('student'); setError(''); setNotice('');
    try {
      await createSchoolStudent(Number(student.group_id), { full_name: student.full_name, grade: student.grade, admission_level: student.admission_level, ...(student.intake_id ? { intake_id: student.intake_id } : {}) });
      setStudent({ group_id: student.group_id, intake_id: '', full_name: '', grade: '', admission_level: '' });
      setNotice('Öquvçi guruh röyxatiga qöşildi.'); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Öquvçini qöşib bölmadi.'); }
    finally { setSaving(''); }
  }

  async function handlePlanSubmit(event: FormEvent) {
    event.preventDefault(); setSaving('plan'); setError(''); setNotice('');
    try {
      await createLessonPlan({ group_id: Number(plan.group_id), lesson_date: plan.lesson_date, topic: plan.topic });
      setPlan({ group_id: plan.group_id, lesson_date: '', topic: '' });
      setNotice('Dars rejasi saqlandi; öqituvçi jurnalida körinadi.'); await refresh();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Dars rejasini saqlab bölmadi.'); }
    finally { setSaving(''); }
  }

  return (
    <main className="school-manager">
      <header className="school-manager-header"><div><span>ROZIY MAKTABI · BOŞQARUV</span><h2>Öqituvçilar va guruhlar</h2><p>Öqituvçi hisobini oçing, guruhni biriktiring va dars mavzularini rejalaştiring.</p></div><button type="button" onClick={() => void refresh()} className="school-manager-refresh"><RefreshCw size={16} /> Yangilaş</button></header>
      {(error || notice) && <div className={`school-manager-message ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>{error ? <CircleAlert size={17} /> : <BookOpenCheck size={17} />}{error || notice}</div>}
      {loading ? <div className="school-manager-loading"><LoaderCircle size={21} className="spin" /> Ma’lumotlar yuklanmoqda…</div> : <>
        <div className="school-manager-overview"><article><span><Users size={19} /></span><div><small>Öqituvçilar</small><strong>{data.teachers.length}</strong></div></article><article><span><GraduationCap size={19} /></span><div><small>Guruhlar</small><strong>{data.groups.length}</strong></div></article><article><span><CalendarPlus size={19} /></span><div><small>Kelgusi dars rejalari</small><strong>{data.lessonPlans.length}</strong></div></article></div>

        <div className="school-manager-grid">
          <section className="school-manager-card"><div className="school-card-heading"><span><UserPlus size={18} /></span><div><h3>Öqituvçi hisobi</h3><p>Umumiy login orqali kiradi.</p></div></div><form onSubmit={handleTeacherSubmit} className="school-manager-form"><label>Ism-familiya<input required maxLength={150} value={teacher.full_name} onChange={event => setTeacher({ ...teacher, full_name: event.target.value })} placeholder="Masalan, Dilnoza Karimova" /></label><label>Email<input required type="email" value={teacher.email} onChange={event => setTeacher({ ...teacher, email: event.target.value })} placeholder="ustoz@example.com" /></label><label>Vaqtinçalik parol<input required minLength={8} type="password" value={teacher.password} onChange={event => setTeacher({ ...teacher, password: event.target.value })} placeholder="Kamida 8 belgi" /></label><button disabled={saving === 'teacher'}>{saving === 'teacher' ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} Öqituvçi qöşiş</button></form></section>

          <section className="school-manager-card"><div className="school-card-heading"><span><Users size={18} /></span><div><h3>Guruh oçiş</h3><p>Guruh va dars jadvalini belgilang.</p></div></div><form onSubmit={handleGroupSubmit} className="school-manager-form"><label>Guruh nomi<input required maxLength={120} value={group.name} onChange={event => setGroup({ ...group, name: event.target.value })} placeholder="Masalan, Ingliz tili · A1" /></label><label>Mas’ul öqituvçi<select required value={group.teacher_id} onChange={event => setGroup({ ...group, teacher_id: event.target.value })}><option value="">Öqituvçini tanlang</option>{data.teachers.map(item => <option value={item.id} key={item.id}>{item.fullName}</option>)}</select></label><label>Filial<select required value={group.filial_id} onChange={event => setGroup({ ...group, filial_id: event.target.value })}><option value="">Filialni tanlang</option>{data.filials.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><div className="school-schedule-fields">{schedule.map((slot, index) => <div className="school-schedule-row" key={index}><select aria-label="Dars kuni" value={slot.day_of_week} onChange={event => setSchedule(current => current.map((item, i) => i === index ? { ...item, day_of_week: Number(event.target.value) } : item))}>{WEEKDAYS.map((day, i) => <option value={i + 1} key={day}>{day}</option>)}</select><input aria-label="Boşlaniş vaqti" type="time" value={slot.start_time} onChange={event => setSchedule(current => current.map((item, i) => i === index ? { ...item, start_time: event.target.value } : item))} /><input aria-label="Tugaş vaqti" type="time" value={slot.end_time} onChange={event => setSchedule(current => current.map((item, i) => i === index ? { ...item, end_time: event.target.value } : item))} />{schedule.length > 1 && <button type="button" className="remove-schedule" onClick={() => setSchedule(current => current.filter((_, i) => i !== index))} aria-label="Jadvalni öçiriş">×</button>}</div>)}</div><button type="button" className="school-add-slot" onClick={() => setSchedule(current => [...current, { ...EMPTY_SLOT }])}><Plus size={14} /> Yana dars vaqti</button><button disabled={!data.teachers.length || !data.filials.length || saving === 'group'}>{saving === 'group' ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} Guruh yaratiş</button></form></section>

          <section className="school-manager-card">
            <div className="school-card-heading"><span><GraduationCap size={18} /></span><div><h3>O&#8216;quvçini guruhga qo&#8216;şiş</h3><p>Qabul testining haqiqiy natijasini kartaga bog&#8216;lang.</p></div></div>
            <form onSubmit={handleStudentSubmit} className="school-manager-form">
              <label>Guruh<select required value={student.group_id} onChange={event => setStudent({ ...student, group_id: event.target.value })}><option value="">Guruhni tanlang</option>{data.groups.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
              <label>Qabul testini tanlang <span className="school-field-hint">(ixtiyoriy)</span><select value={student.intake_id} onChange={event => { const intake = data.completedIntakes.find(item => item.id === event.target.value); setStudent({ ...student, intake_id: event.target.value, ...(intake ? { full_name: intake.fullName, grade: intake.grade, admission_level: intake.testResults.map(result => `${result.subject}: ${result.reached_level}-daraja`).join(' \u00b7 ') } : { full_name: '', grade: '', admission_level: '' }) }); }}><option value="">Qo&#8216;lda kiritiş</option>{data.completedIntakes.map(item => <option value={item.id} key={item.id}>{item.fullName} &middot; {item.testResults.length} ta fan natijasi</option>)}</select></label>
              <label>Ism-familiya<input required maxLength={180} value={student.full_name} onChange={event => setStudent({ ...student, intake_id: '', full_name: event.target.value })} placeholder="O&#8216;quvçi ism-familiyasi" /></label>
              <div className="school-two-fields"><label>Sinf / daraja<input required value={student.grade} onChange={event => setStudent({ ...student, grade: event.target.value })} placeholder="8-sinf / A2" /></label><label>Qabul testi darajasi<input value={student.admission_level} onChange={event => setStudent({ ...student, admission_level: event.target.value })} placeholder="A2 &#183; 18/30" /></label></div>
              <button disabled={!data.groups.length || saving === 'student'}>{saving === 'student' ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} O&#8216;quvçi qo&#8216;şiş</button>
            </form>
          </section>

          <section className="school-manager-card"><div className="school-card-heading"><span><CalendarPlus size={18} /></span><div><h3>Dars rejasini kiritiş</h3><p>Mavzuni menejer belgilaydi, öqituvçi tahrirlamaydi.</p></div></div><form onSubmit={handlePlanSubmit} className="school-manager-form"><label>Guruh<select required value={plan.group_id} onChange={event => setPlan({ ...plan, group_id: event.target.value })}><option value="">Guruhni tanlang</option>{data.groups.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><div className="school-two-fields"><label>Sana<input required type="date" value={plan.lesson_date} onChange={event => setPlan({ ...plan, lesson_date: event.target.value })} /></label><label>Mavzu<input required maxLength={240} value={plan.topic} onChange={event => setPlan({ ...plan, topic: event.target.value })} placeholder="Dars mavzusi" /></label></div><button disabled={!data.groups.length || saving === 'plan'}>{saving === 'plan' ? <LoaderCircle className="spin" size={16} /> : <Plus size={16} />} Rejani saqlaş</button></form></section>
        </div>

        <section className="school-groups-list"><div className="school-card-heading"><span><Users size={18} /></span><div><h3>Biriktirilgan guruhlar</h3><p>Roziy maktabi böyiça faol guruhlar.</p></div></div>{data.groups.length ? <div className="school-groups-table-wrap"><table><thead><tr><th>Guruh</th><th>Filial</th><th>Öqituvçi</th><th>Öquvçilar</th><th>Haftalik jadval</th></tr></thead><tbody>{data.groups.map(item => <tr key={item.id}><td><strong>{item.name}</strong><small>{item.schoolName}</small></td><td>{item.filialName}</td><td>{item.teacherName}</td><td>{item.studentCount}</td><td>{item.schedule.map(slot => `${WEEKDAYS[slot.day_of_week - 1]} · ${slot.start_time}–${slot.end_time}`).join(' / ')}</td></tr>)}</tbody></table></div> : <div className="school-manager-empty">Hozirça guruh yöq. Avval öqituvçi yarating, keyin unga guruh biriktiring.</div>}</section>
      </>}
    </main>
  );
}
