import { useCallback, useEffect, useState } from 'react';
import { cancelStudentTest, getExamQueue, startStudentTest, type ExamQueueData, type ExaminerQueueStudent } from '../services/api';
import { CEFR_SUBJECTS, type CefrLevel, type ExamMode } from '../qabul/flowTypes';
import { assignTablet, releaseTablet, useTablets } from '../qabul/tabletApi';
import { cancelSitting, listExamPapers, startEntranceExam, type ExamPaperChoice } from '../services/examEventsApi';

/** Hali test topshirilmagan fanlar. */
export const untestedSubjects = (student: ExaminerQueueStudent) =>
  student.subjects.filter((name) => !student.testResults.some((result) => result.subject === name));

/** Imtihonchi tanlaydigan vaqt chegaralari (daqiqa); 0 — cheksiz. */
export const TIME_LIMIT_CHOICES = [0, 20, 30, 40, 45, 60, 90] as const;
/** Daraja shartlari: har 10 ta savolda shuncha to'g'ri javob bo'lmasa test to'xtaydi. */
/** Bosqichdagi 15 savoldan shuncha to'g'ri bo'lmasa test to'xtaydi. */
export const MIN_CORRECT_CHOICES = [5, 6] as const;
export type ExamOptions = { time: number; min: number };
export const DEFAULT_EXAM_OPTIONS: ExamOptions = { time: 45, min: 6 };

/** Imtihonchi stoli: navbat, planshetlar va testni boshlash/bekor qilish (admin `ExaminerPanel` bilan bir xil qoidalar). */
export function useExamDesk() {
  const [queue, setQueue] = useState<ExamQueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Record<string, string>>({});
  const [examOptions, setExamOptions] = useState<Record<string, ExamOptions>>({});
  const { tablets, refresh: refreshTablets } = useTablets();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [entrancePapers, setEntrancePapers] = useState<ExamPaperChoice[]>([]);
  const [paperChoice, setPaperChoice] = useState<Record<string, number>>({});

  const refresh = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    try {
      setQueue(await getExamQueue());
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Navbatni yuklab bölmadi.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    // Naşr qilingan qabul varaqlari (skill testi): kamdan-kam özgaradi, bir marta yuklanadi.
    listExamPapers().then((list) => setEntrancePapers(list.filter((paper) => paper.format === 'entrance' && !paper.unsupported))).catch(() => undefined);
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 5000);
    return () => window.clearInterval(interval);
  }, [refresh]);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** CEFR/IELTS kursi — skill varağı (Listening, Reading, Writing); boşqa kurslar — oddiy daraja testi. */
  const isSkillExam = (student: ExaminerQueueStudent, subject: string) => student.examKind === 'skills' && CEFR_SUBJECTS.includes(subject);
  const entrancePapersFor = (subject: string) => entrancePapers.filter((paper) => paper.subject === subject);
  const paperFor = (student: ExaminerQueueStudent, subject: string) => {
    const list = entrancePapersFor(subject);
    return list.find((paper) => paper.id === paperChoice[student.id]) ?? list[0] ?? null;
  };
  /** Eski CEFR darajasi (anketada endi so'ralmaydi) faqat eski yozuvlar uçun qoldi. */
  const modeFor = (student: ExaminerQueueStudent, subject: string): ExamMode =>
    student.claimedCefr && CEFR_SUBJECTS.includes(subject) ? 'cefr' : 'placement';

  async function begin(studentId: string) {
    const student = queue?.students.find((entry) => entry.id === studentId);
    const subject = subjects[studentId] ?? (student ? untestedSubjects(student)[0] ?? student.subjects[0] : undefined);
    if (!student || !subject) return;
    const skill = isSkillExam(student, subject);
    const mode = modeFor(student, subject);
    setBusyId(studentId);
    setError('');
    setNotice('');
    try {
      if (!tablets.some((tablet) => !tablet.assignment && tablet.online)) {
        setError('Böş planşet yöq. Planşet sahifasi oçiq va kutiş rejimida ekanini tekşiring.');
        return;
      }
      if (skill) {
        const paper = paperFor(student, subject);
        if (!paper) {
          setError(`${subject} uçun qabul varağı naşr qilinmagan. Muallif «Savol tuzuvchi» panelida Listening, Reading va Writing varağini yaratıb naşr qilsin.`);
          return;
        }
        try {
          const started = await startEntranceExam({ paperId: paper.id, studentId });
          setNotice(`${student.fullName} uçun «${paper.title}» ${started.tabletId}-planshetda boshlandi.`);
        } finally {
          await refreshTablets();
        }
        await refresh();
        return;
      }
      const chosen = examOptions[studentId] ?? DEFAULT_EXAM_OPTIONS;
      if (mode === 'placement') await startStudentTest(studentId, subject, { timeLimitMin: chosen.time || undefined, minCorrect: chosen.min });
      let assigned: { tabletId: number };
      try {
        assigned = await assignTablet({ studentId, subject, mode, cefr: mode === 'cefr' ? (student.claimedCefr as CefrLevel | null) : null });
      } catch (cause) {
        if (mode === 'placement') await cancelStudentTest(studentId);
        setError(cause instanceof Error ? cause.message : 'Planşetni biriktirib bölmadi.');
        return;
      } finally {
        await refreshTablets();
      }
      setNotice(`${student.fullName} uçun test ${assigned.tabletId}-planshetda boshlandi.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni boşlaş imkoni bölmadi.');
      await refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function cancel(student: { id: string; fullName: string }) {
    const onTablet = tablets.find((tablet) => tablet.assignment?.studentId === student.id);
    if (onTablet?.assignment?.phase !== 'done' && !window.confirm(`${student.fullName} uçun davom etayotgan testni bekor qilasizmi? Belgilangan javoblar saqlanmaydi.`)) return;
    setBusyId(student.id);
    setError('');
    try {
      const job = onTablet?.assignment;
      if (job?.mode === 'paper' && job.sittingId && job.phase !== 'done') {
        // Guruh imtihoni: yozuv navbatga qaytadi, planshetni server o'zi bo'shatadi.
        await cancelSitting(job.sittingId);
      } else {
        if (!onTablet || (job?.mode === 'placement' && job.phase === 'test')) await cancelStudentTest(student.id);
        if (onTablet) await releaseTablet(onTablet.id);
      }
      await refreshTablets();
      try { window.localStorage.removeItem(`today_exam_session_v3_${student.id}`); } catch { /* e'tiborsiz */ }
      setNotice('Test bekor qilindi, planşet böşatildi, öquvçi navbatga qaytdi.');
      await refresh(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Testni bekor qilib bölmadi.');
    } finally {
      setBusyId(null);
    }
  }

  const students = queue?.students ?? [];
  const onTablet = new Set(tablets.flatMap((tablet) => (tablet.assignment ? [tablet.assignment.studentId] : [])));
  // Navbatda: yangi o'quvchilar va hali boshqa fanlari qolgan, test topshirib bo'lganlar
  const waiting = students.filter((student) => student.status !== 'grouped' && !onTablet.has(student.id) && (
    student.examStatus === 'waiting' || (student.examStatus === 'completed' && untestedSubjects(student).length > 0)
  ));
  // Serverda jarayonda, lekin planshetga biriktirilmagan (eski) testlar
  const stuck = students.filter((student) => student.examStatus === 'in_progress' && !onTablet.has(student.id));
  // Bugun yakunlanganlar: bugun ro'yxatdan o'tgan yoki bugun natija olgan (eski, boshqa fani qolganlar bu yerga kirmaydi)
  const dayStart = new Date().setHours(0, 0, 0, 0);
  const completed = students.filter((student) => student.examStatus === 'completed' && (
    new Date(student.createdAt).getTime() >= dayStart || student.testResults.some((result) => result.completed_at && new Date(result.completed_at).getTime() >= dayStart)
  ));
  const freeTablets = tablets.filter((tablet) => tablet.online && !tablet.assignment).length;

  return {
    loading, refreshing, busyId, error, notice, setError, setNotice, tablets, students, waiting, stuck, completed, freeTablets,
    inProgress: onTablet.size + stuck.length,
    isSkillExam, entrancePapersFor, paperFor, setPaperChoice,
    subjectFor: (student: ExaminerQueueStudent) => subjects[student.id] ?? (untestedSubjects(student).length ? untestedSubjects(student) : student.subjects)[0] ?? '',
    optionsFor: (student: ExaminerQueueStudent) => examOptions[student.id] ?? DEFAULT_EXAM_OPTIONS,
    setOptions: (studentId: string, patch: Partial<ExamOptions>) => setExamOptions((current) => ({ ...current, [studentId]: { ...(current[studentId] ?? DEFAULT_EXAM_OPTIONS), ...patch } })),
    setSubject: (studentId: string, subject: string) => setSubjects((current) => ({ ...current, [studentId]: subject })),
    refresh, begin, cancel,
  };
}
