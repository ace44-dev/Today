import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SheetEntryDto {
  @Type(() => Number) @IsInt() @Min(1) studentId: number;
  @IsIn(['present', 'late', 'absent']) attendance: 'present' | 'late' | 'absent';
}

export class SaveSheetDto {
  @Type(() => Number) @IsInt() @Min(1) groupId: number;
  @Matches(DATE, { message: 'Sana YYYY-MM-DD körinişida bölsin.' }) date: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => SheetEntryDto) entries: SheetEntryDto[];
}

export class UpdateAttendanceSettingsDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(180) graceMinutes?: number;
  /** O'qituvchi davomat olmasa, shu daqiqada guruh menejeri va o'qituvchiga ogohlantirish. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(179) warnMinutes?: number;
  /** Kelmagan o'quvchi bilan bog'lanib izoh yozish muddati (davomat olinganidan keyin, KPI uchun). */
  @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(240) contactMinutes?: number;
}

export class AbsenceContactDto {
  @IsString() @MaxLength(500) note: string;
}
