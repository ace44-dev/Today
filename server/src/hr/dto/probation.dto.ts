import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Bir qatlam sozlamasi. `null` = bu qatlamda belgilanmagan (yuqoridan meros olinadi). */
export class UpsertPaySettingsDto {
  @IsIn(['global', 'position', 'employee'])
  scope: 'global' | 'position' | 'employee';

  @ValidateIf((o: UpsertPaySettingsDto) => o.scope !== 'global') @Type(() => Number) @IsInt() @Min(1)
  refId?: number;

  @ValidateIf((o: UpsertPaySettingsDto) => o.monthlySalary != null) @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000_000)
  monthlySalary?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.probationDays != null) @Type(() => Number) @IsInt() @Min(1) @Max(60)
  probationDays?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.probationDailyPay != null) @Type(() => Number) @IsNumber() @Min(0) @Max(100_000_000)
  probationDailyPay?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.testQuestionCount != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  testQuestionCount?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.passPercent != null) @Type(() => Number) @IsInt() @Min(1) @Max(100)
  passPercent?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.maxRetries != null) @Type(() => Number) @IsInt() @Min(0) @Max(10)
  maxRetries?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.testIntervalDays != null) @Type(() => Number) @IsInt() @Min(1) @Max(365)
  testIntervalDays?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.latePenaltyPerMin != null) @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000)
  latePenaltyPerMin?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.lateFreeMin != null) @Type(() => Number) @IsInt() @Min(0) @Max(10_000)
  lateFreeMin?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.vacationDaysPerYear != null) @Type(() => Number) @IsInt() @Min(0) @Max(120)
  vacationDaysPerYear?: number | null;

  /** Jarimalar: har kechikish uchun qat'iy summa (söm). */
  @ValidateIf((o: UpsertPaySettingsDto) => o.latePenaltyPerTime != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  latePenaltyPerTime?: number | null;

  /** Jarimalar: oyiga jarimasiz ta'til kunlari va undan oshgan har kun uchun summa. */
  @ValidateIf((o: UpsertPaySettingsDto) => o.leaveFreeDaysPerMonth != null) @Type(() => Number) @IsInt() @Min(0) @Max(31)
  leaveFreeDaysPerMonth?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.leavePenaltyPerDay != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  leavePenaltyPerDay?: number | null;

  /** Jarimalar: imtihon yoki davriy test natijasi shu foizdan past bo'lsa, har biri uchun summa. */
  @ValidateIf((o: UpsertPaySettingsDto) => o.examMinPercent != null) @Type(() => Number) @IsInt() @Min(0) @Max(100)
  examMinPercent?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.examPenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  examPenalty?: number | null;

  /** Jarimalar: ruxsatsiz (ta'til so'ramagan yoki rad etilgan) kelmagan har ish kuni uchun summa. */
  @ValidateIf((o: UpsertPaySettingsDto) => o.absentPenaltyPerDay != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  absentPenaltyPerDay?: number | null;

  /** Jarimalar: kurs (yo'riqnoma) yakuniy imtihonidan o'tolmagan yoki topshirmagan har holat uchun summa. */
  @ValidateIf((o: UpsertPaySettingsDto) => o.courseExamPenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  courseExamPenalty?: number | null;

  /** Kechikish: bir kunda shuncha daqiqa yoki ko'p kech qolsa, daqiqalik jarima o'rniga bitta katta jarima. */
  @ValidateIf((o: UpsertPaySettingsDto) => o.lateBigAfterMin != null) @Type(() => Number) @IsInt() @Min(1) @Max(1440)
  lateBigAfterMin?: number | null;

  /** Kechikish: katta jarima summasi (chegaradan oshgan har kun uchun). */
  @ValidateIf((o: UpsertPaySettingsDto) => o.lateBigPenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  lateBigPenalty?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.earlyPenaltyPerMin != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  earlyPenaltyPerMin?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.breakPenaltyPerMin != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  breakPenaltyPerMin?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.noCheckoutPenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  noCheckoutPenalty?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.permitPenaltyPerMin != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  permitPenaltyPerMin?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.permitDayPenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  permitDayPenalty?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.lessonLatePerMin != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  lessonLatePerMin?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.lessonOutsidePenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  lessonOutsidePenalty?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.weeklyReviewPenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  weeklyReviewPenalty?: number | null;

  @ValidateIf((o: UpsertPaySettingsDto) => o.taskOverduePenalty != null) @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000)
  taskOverduePenalty?: number | null;
}

export class StartProbationDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60)
  days?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100_000_000)
  dailyPay?: number;
}

class TestPlanItemDto {
  @Type(() => Number) @IsInt() @Min(1) lessonId: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(200) count: number;
}

export class TestPlanDto {
  @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => TestPlanItemDto) items: TestPlanItemDto[];
}

export class ExtendProbationDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(7) days: number;
}

export class ProbationNoteDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  reason?: string;
}

export class MarkPaidDto {
  @IsIn([true, false])
  paid: boolean;
}
