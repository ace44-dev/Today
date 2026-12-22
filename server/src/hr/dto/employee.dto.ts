import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min,
  MinLength, ValidateIf,
} from 'class-validator';
import { PartialType } from '@nestjs/swagger';
import { EMPLOYEE_STATUSES, PAY_TYPES } from '../hr-import-logic.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

export class CreateEmployeeDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(80)
  lastName: string;

  @Transform(trim) @IsString() @MinLength(1) @MaxLength(80)
  firstName: string;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(80)
  middleName?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tuğilgan sana YYYY-OO-KK bölsin.' })
  birthDate?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsIn(['male', 'female'])
  gender?: 'male' | 'female' | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(20)
  passportSeries?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Matches(/^\d{14}$/, { message: 'PINFL 14 ta raqam bölişi kerak.' })
  pinfl?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(30)
  phone?: string | null;

  @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() || null : value))
  @ValidateIf((_o, v) => v !== null) @IsEmail() @MaxLength(255)
  email?: string | null;

  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1)
  filialId?: number | null;

  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1)
  departmentId?: number | null;

  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1)
  positionId?: number | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-OO-KK bölsin.' })
  hireDate?: string | null;

  @IsIn(EMPLOYEE_STATUSES)
  status: (typeof EMPLOYEE_STATUSES)[number];

  @IsIn(PAY_TYPES)
  payType: (typeof PAY_TYPES)[number];

  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 0 }) @Min(0) @Max(9_999_999_999)
  payAmount: number;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(300)
  address?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(120)
  emergencyName?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(30)
  emergencyPhone?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(200)
  education?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(2000)
  notes?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-OO-KK bölsin.' })
  dismissedAt?: string | null;

  @IsOptional() @Transform(emptyToNull) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(200)
  dismissedReason?: string | null;

  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1)
  userId?: number | null;
}

export class UpdateEmployeeDto extends PartialType(CreateEmployeeDto) {}

export class CreateDepartmentDto {
  @Transform(trim) @IsString() @MinLength(2) @MaxLength(120)
  name: string;
}

export class CreatePositionDto {
  @IsInt() @Min(1)
  departmentId: number;

  @Transform(trim) @IsString() @MinLength(2) @MaxLength(120)
  name: string;
}

/** Excel ko'rishdan keyin tasdiqlangan qatorlar. `filialId` — mijoz "filial moslash" qadamida tanlagan. */
export class ImportEmployeeRowDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(80) last_name: string;
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(80) first_name: string;
  @IsOptional() @IsString() @MaxLength(80) middle_name?: string;
  @IsOptional() @ValidateIf((_o, v) => v !== null) @IsInt() @Min(1) filialId?: number | null;
  @IsOptional() @IsString() @MaxLength(120) department?: string;
  @IsOptional() @IsString() @MaxLength(120) position?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() @MaxLength(255) email?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) birth_date?: string;
  @IsOptional() @IsIn(['male', 'female']) gender?: 'male' | 'female';
  @IsOptional() @IsString() @MaxLength(20) passport_series?: string;
  @IsOptional() @Matches(/^\d{14}$/) pinfl?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) hire_date?: string;
  @IsIn(EMPLOYEE_STATUSES) status: (typeof EMPLOYEE_STATUSES)[number];
  @IsIn(PAY_TYPES) pay_type: (typeof PAY_TYPES)[number];
  @IsNumber({ maxDecimalPlaces: 0 }) @Min(0) @Max(9_999_999_999) pay_amount: number;
  @IsOptional() @IsString() @MaxLength(300) address?: string;
}

export class ImportEmployeesCommitDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000)
  @Type(() => ImportEmployeeRowDto)
  rows: ImportEmployeeRowDto[];
}
