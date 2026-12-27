import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type UserRole =
  | 'superadmin'
  | 'manager'
  | 'examiner'
  | 'teacher'
  | 'publisher'
  | 'student'
  | 'author'
  | 'warehouse'
  | 'branch'
  | 'tablet'
  | 'yurist'
  | 'accountant'
  | 'hr'
  | 'support_teacher'
  | 'head_manager'
  | 'chief_accountant'
  | 'head_teacher'
  | 'sales'
  | 'project_manager';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'full_name', length: 150 })
  fullName: string;

  @Column({
    type: 'varchar',
    length: 255,
    unique: true,
    nullable: true,
  })
  email: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ name: 'password_hash', length: 255 })
  passwordHash: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'student',
  })
  role: UserRole;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /** Oylik maosh (so'm), faqat superadmin belgilaydi. */
  @Column({
    name: 'monthly_salary', type: 'numeric', precision: 12, scale: 2, nullable: true,
    transformer: { to: (value: number | null) => value, from: (value: string | null) => (value === null ? null : Number(value)) },
  })
  monthlySalary: number | null;

  /** Lavozim (ixtiyoriy). */
  @Column({ type: 'varchar', length: 120, nullable: true })
  position: string | null;

  /** Filial xodimi (`branch`) qaysi filial nomidan buyurtma beradi. */
  @Column({ name: 'branch_name', type: 'varchar', length: 120, nullable: true })
  branchName: string | null;

  /** Xodim ishlaydigan filial (markaziy rollarda va yuristda bo'sh; yurist `user_filials` orqali). */
  @Column({ name: 'filial_id', type: 'int', nullable: true })
  filialId: number | null;

  /** O'qituvchining fani. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  subject: string | null;

  /** Profil rasmi (yuklangan fayl yo'li). */
  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string | null;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @Column({ name: 'failed_logins', type: 'integer', default: 0 })
  failedLogins: number;

  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @Column({ name: 'password_changed_at', type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
