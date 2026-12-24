import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Xodim yoki HR yozadigan ta'til so'rovi. */
export class LeaveRequestDto {
  @IsIn(['vacation', 'sick', 'day_off', 'unpaid', 'early_leave', 'late_arrival'], { message: 'So‘rov turi noto‘g‘ri' })
  kind: 'vacation' | 'sick' | 'day_off' | 'unpaid' | 'early_leave' | 'late_arrival';

  /** Erta ketiş yoki kech keliş vaqti (HH:MM): faqat shu ikki turda. */
  @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Vaqt SS:DD ko‘rinişida bölişi kerak' }) timeAt?: string;

  @Matches(DATE, { message: 'Boshlanish sanasi noto‘g‘ri' }) dateFrom: string;
  @Matches(DATE, { message: 'Tugash sanasi noto‘g‘ri' }) dateTo: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) reason?: string;
}

/** HR ta'tilni xodim nomidan to'g'ridan-to'g'ri tasdiqlangan holda yozadi. */
export class HrLeaveCreateDto extends LeaveRequestDto {
  @Type(() => Number) @IsInt() employeeId: number;
}

export class LeaveDecisionDto {
  @IsIn(['approved', 'rejected'], { message: 'Qaror noto‘g‘ri' })
  decision: 'approved' | 'rejected';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(300) note?: string;
}

export class GeneratePayrollDto {
  @Matches(MONTH, { message: 'Oy YYYY-OO ko‘rinişida bölişi kerak' }) month: string;
  @IsOptional() @Type(() => Number) @IsInt() filialId?: number;
}

export class PayrollAdjustmentDto {
  @IsIn(['bonus', 'deduction'], { message: 'Tur noto‘g‘ri' }) kind: 'bonus' | 'deduction';
  @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000_000) amount: number;
  @Transform(trim) @IsString() @MaxLength(200) note: string;
}
