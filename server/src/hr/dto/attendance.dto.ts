import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min,
  MinLength, ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class UpsertShiftDto {
  @Transform(trim) @IsString() @MinLength(1) @MaxLength(80)
  name: string;

  @Matches(TIME, { message: 'Boşlanış vaqti SS:DD ko‘rinişida bölişi kerak' })
  startTime: string;

  @Matches(TIME, { message: 'Tugaş vaqti SS:DD ko‘rinişida bölişi kerak' })
  endTime: string;

  @Type(() => Number) @IsInt() @Min(0) @Max(120)
  graceMin: number;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7) @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true })
  workDays: number[];

  @IsOptional() @IsBoolean()
  isActive?: boolean;

  /** Tanaffus (ovqatlanish) vaqti, ixtiyoriy: ikkalasi birga beriladi yoki ikkalasi ham bo'sh. */
  @ValidateIf((_o, v) => v != null && v !== '') @Matches(TIME, { message: 'Tanaffus boşlanişi SS:DD ko‘rinişida bölişi kerak' })
  breakStart?: string | null;

  @ValidateIf((_o, v) => v != null && v !== '') @Matches(TIME, { message: 'Tanaffus tugaşi SS:DD ko‘rinişida bölişi kerak' })
  breakEnd?: string | null;

  /** Kunlik vaqt (ixtiyoriy): hafta kuni (1-7) → { start, end }. Ko'rsatilmagan kun umumiy vaqtni oladi. */
  @IsOptional() @IsObject()
  dayTimes?: Record<string, { start: string; end: string }>;
}

export class AssignShiftDto {
  @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1)
  shiftId: number | null;

  @IsOptional() @ValidateIf((_o, v) => v !== null) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Vaqt HH:MM körinişida bölişi kerak' })
  startTime?: string | null;

  @IsOptional() @ValidateIf((_o, v) => v !== null) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Vaqt HH:MM körinişida bölişi kerak' })
  endTime?: string | null;
}

export class FilialGeoDto {
  @Type(() => Number) @IsNumber() @Min(-90) @Max(90)
  lat: number;

  @Type(() => Number) @IsNumber() @Min(-180) @Max(180)
  lng: number;

  @Type(() => Number) @IsInt() @Min(20) @Max(2000)
  radiusM: number;
}

export class ReviewAttendanceDto {
  @IsIn(['ok', 'rejected'])
  status: 'ok' | 'rejected';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(300)
  note?: string;
}
