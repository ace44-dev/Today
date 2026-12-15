/** Faqat ishlab chiqishda: `?demo=1` bilan ochilganda o'qituvchi paneli namunaviy ma'lumot bilan to'ladi. */
import { isLocalDevHost } from './subdomains';
import type { Task } from './tasksApi';
import type { AttendanceWindow, JournalLessonSummary, JournalRosterEntry, TeacherDashboardData, TeacherGroup, TeacherScheduleSlot } from './teacherApi';

const KEY = 'teacher_demo';

/** Demo standart O'CHIQ: panel haqiqiy ma'lumotni ko'rsatadi. Faqat dev'da `?demo=1` bilan yoqiladi, `?demo=0` bilan o'chadi. */
export function isTeacherDemo() {
  if (!import.meta.env.DEV && !isLocalDevHost()) return false;
  const flag = new URLSearchParams(window.location.search).get('demo');
  if (flag === '1') sessionStorage.setItem(KEY, 'on');
  if (flag === '0') sessionStorage.removeItem(KEY);
  return sessionStorage.getItem(KEY) === 'on';
}

const pad = (value: number) => String(value).padStart(2, '0');
const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
function nowMinutes() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Number(values.hour) % 24 * 60 + Number(values.minute);
}
function todayDay() {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const v = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(Number(v.year), Number(v.month) - 1, Number(v.day), 12);
  return { iso: `${v.year}-${v.month}-${v.day}`, dow: ((date.getDay() + 6) % 7) + 1 };
}

const TOPICS = ['Reading: True / False / Not Given', 'Kvadrat tenglamalar', 'Nyuton qonunlari', 'Present Perfect', 'Organik birikmalar', 'Listening: Part 3', 'Funksiya grafigi'];
const NAMES = ['Azizbek Karimov', 'Madina Yusupova', 'Jasur Rahmonov', 'Dilnoza Aliyeva', 'Sardor Tursunov', 'Malika Qodirova', 'Bobur Ismoilov', 'Nigora Sobirova', 'Otabek Xolmatov', 'Zarina Ergasheva', 'Sherzod Nazarov', 'Kamola Hakimova'];

function groups(): TeacherGroup[] {
  const { dow } = todayDay();
  const now = nowMinutes();
  const at = (offset: number) => clock(Math.min(Math.max(now + offset, 0), 1439));
  const slot = (day: number, start: string, end: string): TeacherScheduleSlot => ({ day_of_week: day, start_time: start, end_time: end });
  const other = (days: number[], start: string, end: string) => days.filter((day) => day !== dow).map((day) => slot(day, start, end));
  return [
    { id: 1, name: 'IELTS 6.5 — ertalabki', subject: 'IELTS', roomName: '2-xona', studentCount: 12, averageGrade: 4.4, nextLessonDate: null, schedule: [slot(dow, at(-230), at(-140)), ...other([2, 4, 6], '09:00', '10:30')] },
    { id: 2, name: 'Matematika 9-sinf', subject: 'Matematika', roomName: '5-xona', studentCount: 15, averageGrade: 3.9, nextLessonDate: null, schedule: [slot(dow, at(-125), at(-35)), ...other([1, 3, 5], '11:00', '12:30')] },
    { id: 3, name: 'Fizika 8-sinf', subject: 'Fizika', roomName: '1-xona', studentCount: 14, averageGrade: 4.1, nextLessonDate: null, schedule: [slot(dow, at(-20), at(70)), ...other([2, 5], '14:00', '15:30')] },
    { id: 4, name: 'Ingliz tili A2', subject: 'Ingliz tili', roomName: '3-xona', studentCount: 9, averageGrade: 2.8, nextLessonDate: null, schedule: [slot(dow, at(90), at(180)), ...other([1, 3], '16:00', '17:30')] },
    { id: 5, name: 'Kimyo 10-sinf', subject: 'Kimyo', roomName: null, studentCount: 11, averageGrade: null, nextLessonDate: null, schedule: [slot(dow, at(195), at(285)), ...other([4, 6], '10:00', '11:30')] },
  ];
}

export function demoDashboard(): TeacherDashboardData {
  const { iso } = todayDay();
  const list = groups();
  return {
    teacher: { id: 1, fullName: 'Azizbek Karimov', email: '' },
    groups: list,
    upcomingLessons: list.map((group, index) => ({ id: index + 1, groupId: group.id, groupName: group.name, lessonDate: iso, topic: TOPICS[index], schedule: group.schedule })),
  };
}

export function demoGroup(id: number) {
  const group = groups().find((item) => item.id === id) ?? groups()[0];
  const { iso } = todayDay();
  const count = Math.min(group.studentCount, NAMES.length);
  return {
    group: { id: group.id, name: group.name, schedule: group.schedule, subject: group.subject, roomName: group.roomName },
    students: NAMES.slice(0, count).map((fullName, index) => ({ id: id * 100 + index, fullName, grade: `${8 + (id % 3)}-sinf`, admissionLevel: index % 3 ? 'B1' : 'A2', averageGrade: Number((3 + ((index * 7) % 20) / 10).toFixed(1)), attendedLessons: 20 - (index % 4), journalCount: 20 })),
    lessonPlans: [0, 1, 2, 3, 4].map((offset) => {
      const date = new Date(`${iso}T12:00:00`); date.setDate(date.getDate() + offset);
      return { id: offset + 1, lessonDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`, topic: TOPICS[(offset + id) % TOPICS.length], homework: offset ? '' : '12-mashq, 45-bet' };
    }),
    metrics: { averageGrade: group.averageGrade, absentCount: 3, issueCount: 1 },
  };
}

/** Demo davomat holatlari: bugun — ochiq (10 daqiqa qoldi), kecha — yopiq, undan oldingi kun — menejer olgan, qolganlari — o'qituvchi olgan. */
function demoAttendance(date: string): AttendanceWindow {
  const base = new Date(`${todayDay().iso}T12:00:00`).getTime();
  const days = Math.round((new Date(`${date}T12:00:00`).getTime() - base) / 86_400_000);
  const grace = 15;
  if (days === 0) return { state: 'open', startsAt: new Date(Date.now() - 5 * 60_000).toISOString(), deadlineAt: new Date(Date.now() + (grace - 5) * 60_000).toISOString(), graceMinutes: grace };
  if (days === -1) return { state: 'locked', startsAt: null, deadlineAt: null, graceMinutes: grace };
  if (days === -2) return { state: 'taken_by_staff', startsAt: null, deadlineAt: null, graceMinutes: grace };
  return { state: 'taken', startsAt: null, deadlineAt: null, graceMinutes: grace };
}

export function demoJournal(groupId: number, date: string) {
  const count = Math.min(groups().find((item) => item.id === groupId)?.studentCount ?? 10, NAMES.length);
  const students: JournalRosterEntry[] = NAMES.slice(0, count).map((fullName, index) => ({
    studentId: groupId * 100 + index, fullName, grade: `${8 + (groupId % 3)}-sinf`,
    attendance: index === 2 ? 'absent' : index === 5 ? 'late' : 'present',
    lessonGrade: index === 2 ? null : [5, 4, null, 3, 5, 4, 2, 4, 5, null, 3, 4][index],
    homeworkGrade: [4, 5, 3, null, 5, 4, 3, 4, 5, 4, null, 5][index],
    conductGrade: index === 2 ? null : [5, 5, null, 4, 5, 4, 3, 5, 5, null, 4, 5][index],
    note: index === 6 ? 'Darsda chalg‘idi' : '',
  }));
  return { lesson: { id: 1, topic: TOPICS[(Number(date.slice(-2)) + groupId) % TOPICS.length], homework: '12-mashq, 45-bet', materialUrl: null, materialName: '', attendance: demoAttendance(date) }, students };
}

export function demoJournalRange(groupId: number, from: string, to: string): { lessons: JournalLessonSummary[] } {
  const lessons: JournalLessonSummary[] = [];
  const cursor = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  const { iso } = todayDay();
  while (cursor <= end && lessons.length < 14) {
    const date = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}-${pad(cursor.getDate())}`;
    if (date <= iso && (cursor.getDay() !== 0 || date === iso)) {
      const journal = demoJournal(groupId, date);
      lessons.push({ id: lessons.length + 1, lessonDate: date, topic: journal.lesson.topic, homework: journal.lesson.homework, attendance: journal.lesson.attendance, entries: journal.students.map((student) => ({ studentId: student.studentId, fullName: student.fullName, lessonGrade: student.lessonGrade, homeworkGrade: student.homeworkGrade, conductGrade: student.conductGrade, attendance: student.attendance, note: student.note })) });
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return { lessons };
}

export function demoStudent(id: number) {
  const groupId = Math.max(1, Math.floor(id / 100));
  const index = id % 100;
  const group = groups().find((item) => item.id === groupId) ?? groups()[0];
  const { iso } = todayDay();
  const history = Array.from({ length: 10 }, (_, step) => {
    const date = new Date(`${iso}T12:00:00`); date.setDate(date.getDate() - step * 2 - 1);
    const grade = (offset: number) => ((step * 3 + index + offset) % 6 === 0 ? null : 3 + ((step + index + offset) % 3));
    return {
      lessonDate: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
      topic: TOPICS[(step + groupId) % TOPICS.length],
      lessonGrade: grade(0), homeworkGrade: grade(1), conductGrade: grade(2),
      attendance: (step % 7 === 3 ? 'absent' : step % 5 === 4 ? 'late' : 'present') as 'present' | 'late' | 'absent',
      note: step === 2 ? 'Faol qatnashdi' : '',
    };
  });
  return {
    student: {
      id, fullName: NAMES[index % NAMES.length], grade: `${8 + (groupId % 3)}-sinf`, admissionLevel: 'B1',
      admissionTestResults: [{ subject: 'Ingliz tili', score: 38, total: 50, reached_level: 3, completed_at: `${iso}T09:00:00` }],
      groupId: group.id, groupName: group.name,
    },
    history,
  };
}

/** Namunaviy vazifalar (menejer bergan). */
export function demoTasks(): Task[] {
  const day = (offset: number, hour = 12, minute = 0) => { const date = new Date(); date.setDate(date.getDate() + offset); date.setHours(hour, minute, 0, 0); return date; };
  const dateOnly = (offset: number) => { const date = day(offset); return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; };
  const make = (id: number, title: string, description: string, due: number | null, steps: Array<[string, Date | null]>): Task => {
    const done = steps.filter(([, at]) => at).length;
    const status = done === 0 ? 'pending' : done === steps.length ? 'completed' : 'in_progress';
    return {
      id, title, description, assigneeId: 1, assigneeName: 'Azizbek Karimov', assigneeRole: 'teacher', createdByName: 'Dilshod Rahimov', createdById: 2,
      dueDate: due == null ? null : dateOnly(due), createdAt: day(-6).toISOString(), kpiAmount: 0, kpiAwarded: false,
      steps: steps.map(([stepTitle, at], index) => ({ id: id * 10 + index, position: index + 1, title: stepTitle, completedAt: at ? at.toISOString() : null })),
      status, doneSteps: done, totalSteps: steps.length, progress: Math.round((done / steps.length) * 100),
      overdue: due != null && due < 0 && status !== 'completed',
    };
  };
  return [
    make(1, 'IELTS guruhi uchun mock test o‘tkazish', 'Reading va Listening qismlarini bitta darsda o‘tkazing, natijalarni menejerga yuboring.', -1, [
      ['Test variantini tanlash', day(-4, 10, 15)], ['O‘quvchilarni ogohlantirish', null], ['Testni o‘tkazish', null], ['Natijalarni tizimga kiritish', null]]),
    make(2, 'Yangi chorak dars rejalarini topshirish', 'Barcha guruhlar bo‘yicha mavzular ro‘yxati. Dars rejasi bo‘limiga kiriting.', 2, [
      ['Mavzular ro‘yxatini tuzish', day(-3, 15, 40)], ['Uyga vazifalarni belgilash', day(-1, 9, 5)], ['Menejerga tasdiqlash uchun yuborish', null]]),
    make(3, 'Ota-onalar yig‘ilishiga tayyorgarlik', 'Yig‘ilishda har bir o‘quvchining o‘zlashtirishi haqida qisqa ma’lumot bering.', 9, [
      ['O‘quvchilar natijalarini yig‘ish', null], ['Kam o‘zlashtirayotganlar ro‘yxatini tuzish', null], ['Taqdimot tayyorlash', null], ['Yig‘ilishda ishtirok etish', null]]),
    make(4, 'Oylik davomat hisobotini yuborish', '', -8, [
      ['Davomatni tekshirish', day(-12, 11, 0)], ['Hisobotni tuzish', day(-10, 14, 30)], ['Menejerga yuborish', day(-9, 16, 10)]]),
  ];
}

export function demoCompleteStep(task: Task, stepId: number): Task {
  const steps = task.steps.map((step) => (step.id === stepId ? { ...step, completedAt: new Date().toISOString() } : step));
  const done = steps.filter((step) => step.completedAt).length;
  const status = done === steps.length ? 'completed' : done > 0 ? 'in_progress' : 'pending';
  return { ...task, steps, doneSteps: done, progress: Math.round((done / steps.length) * 100), status, overdue: task.overdue && status !== 'completed' };
}
