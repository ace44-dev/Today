import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, Matches, Max, Min, ValidateNested } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class SheetEntryDto {
  @Type(() => Number) @IsInt() @Min(1) studentId: number;
  @IsIn(['present', 'late', 'absent']) attendance: 'present' | 'late' | 'absent';
}

export class SaveSheetDto {
  @Type(() => Number) @IsInt() @Min(1) groupId: number;
  @Matches(DATE, { message: 'Sana YYYY-MM-DD ko‘rinishida bo‘lsin.' }) date: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => SheetEntryDto) entries: SheetEntryDto[];
}

export class UpdateAttendanceSettingsDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(180) graceMinutes: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) teacherKpi: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(100_000_000) managerKpi: number;
}
