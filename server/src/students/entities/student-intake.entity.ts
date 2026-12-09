import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type CefrOutcome = {
  claimed: string;
  skills: { skill: 'listening' | 'reading'; correct: number; total: number }[];
  /** Ikkala skill ham 60%+ bo'lsa — aytilgan daraja tasdiqlangan. */
  confirmed: boolean;
  finishedAt: string;
};

export type StudentStatus = 'waiting' | 'testing' | 'tested' | 'grouped';

export type StudentTestResult = {
  subject: string;
  score: number;
  total: number;
  reached_level: number;
  completed_at: string;
  confirmed?: boolean;
  reviewed_at?: string;
  /** Daraja/mavzu bo'yicha tafsilot (yangi testlarda). */
  analysis?: {
    levels: Array<{ level: number; correct: number; total: number }>;
    topics: Array<{ topic: string; correct: number; total: number }>;
    wrong: string[];
  };
};

export type StudentExamStatus = 'waiting' | 'in_progress' | 'completed';

export type StudentExamQuestion = {
  id: number;
  prompt: string;
  choices: string[];
  answerIndex: number;
  topic?: string;
};

@Entity('student_intakes')
export class StudentIntake {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'full_name', type: 'text' })
  fullName: string;

  @Column({ type: 'text', default: '' })
  phone1: string;

  @Column({ type: 'text', default: '' })
  phone2: string;

  @Column({ name: 'birth_date', type: 'text', default: '' })
  birthDate: string;

  @Column({ type: 'text', default: '' })
  district: string;

  @Column({ type: 'text', default: '' })
  mahalla: string;

  @Column({ type: 'text', default: '' })
  street: string;

  @Column({ name: 'house_no', type: 'text', default: '' })
  houseNo: string;

  @Column({ type: 'text', default: '' })
  school: string;

  @Column({ type: 'text', default: '' })
  grade: string;

  @Column({ name: 'father_name', type: 'text', default: '' })
  fatherName: string;

  @Column({ name: 'father_job', type: 'text', default: '' })
  fatherJob: string;

  @Column({ name: 'father_phone', type: 'text', default: '' })
  fatherPhone: string;

  @Column({ name: 'mother_name', type: 'text', default: '' })
  motherName: string;

  @Column({ name: 'mother_job', type: 'text', default: '' })
  motherJob: string;

  @Column({ name: 'mother_phone', type: 'text', default: '' })
  motherPhone: string;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  subjects: string[];

  @Column({ type: 'text', default: '' })
  medium: string;

  @Column({ type: 'text', default: '' })
  goal: string;

  @Column({ type: 'text', default: '' })
  source: string;

  @Column({ type: 'boolean', default: false })
  consent: boolean;

  @Column({ name: 'test_results', type: 'jsonb', default: () => "'[]'::jsonb" })
  testResults: StudentTestResult[];

  @Column({ type: 'varchar', length: 20, default: 'waiting' })
  status: StudentStatus;

  @Column({ name: 'registered_by', type: 'integer', nullable: true })
  registeredBy: number | null;

  @Column({ name: 'exam_status', type: 'text', default: 'waiting' })
  examStatus: StudentExamStatus;

  @Column({ name: 'test_subject', type: 'text', nullable: true })
  testSubject: string | null;

  /** Test ochilganda tuzilgan 40 savol (javoblar bilan) — tekshirish shundan. */
  @Column({ name: 'test_questions', type: 'jsonb', nullable: true })
  testQuestions: StudentExamQuestion[] | null;

  /** O'quvchi o'zini shu CEFR darajasida deydi (menejer yozadi). */
  @Column({ name: 'claimed_cefr', type: 'varchar', length: 2, nullable: true })
  claimedCefr: string | null;

  /** Qulay dars vaqtlari (menejer formasida belgilanadi). */
  @Column({ name: 'preferred_times', type: 'text', array: true, default: () => "'{}'" })
  preferredTimes: string[];

  /** CEFR skill testi natijasi (planshet yozadi). */
  @Column({ name: 'cefr_outcome', type: 'jsonb', nullable: true })
  cefrOutcome: CefrOutcome | null;

  /** Psixologik so'rovnoma: savol id → tanlangan variant indeksi. */
  @Column({ name: 'psych_answers', type: 'jsonb', nullable: true })
  psychAnswers: Record<string, number> | null;

  /** So'rovnoma natijasi savol matni bilan birga (savollar keyin o'zgarsa ham o'qiladi). */
  @Column({ name: 'psych_snapshot', type: 'jsonb', nullable: true })
  psychSnapshot: { key: string; category: string; prompt: string; answer: string; index: number; flag: boolean }[] | null;

  @Column({ name: 'psych_finished_at', type: 'timestamptz', nullable: true })
  psychFinishedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
