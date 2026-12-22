import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';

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
}

export class StartProbationDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60)
  days?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100_000_000)
  dailyPay?: number;
}

export class ProbationNoteDto {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  reason?: string;
}

export class MarkPaidDto {
  @IsIn([true, false])
  paid: boolean;
}
