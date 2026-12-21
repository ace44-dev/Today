import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min,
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
}

export class AssignShiftDto {
  @ValidateIf((_o, v) => v !== null) @Type(() => Number) @IsInt() @Min(1)
  shiftId: number | null;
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
