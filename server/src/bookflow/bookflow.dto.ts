import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';

export class LineDto {
  @Matches(/^\d+$/, { message: 'Kitob noto‘g‘ri.' }) bookId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) quantity: number;
}

const lines = () => [IsArray(), ArrayMinSize(1), ArrayMaxSize(100), ValidateNested({ each: true }), Type(() => LineDto)];
const apply = (decorators: PropertyDecorator[]) => (target: object, key: string) => decorators.forEach((decorator) => decorator(target, key));

export class CreateRequestDto {
  @IsString() @MaxLength(120) branchId: string;
  @apply(lines()) lines: LineDto[];
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ShipRequestDto {
  @apply(lines()) lines: LineDto[];
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'To‘lov muddatini kiriting.' }) dueDate: string;
}

export class PaidDto {
  @IsBoolean() paid: boolean;
}

export class CreatePrintOrderDto {
  @apply(lines()) lines: LineDto[];
  @IsArray() @ArrayMaxSize(100) @Type(() => Number) @IsInt({ each: true }) requestIds: number[];
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class HandOutDto {
  @IsString() @MaxLength(120) branchId: string;
  @Matches(/^\d+$/) bookId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) quantity: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AdjustStockDto {
  @IsString() @MaxLength(120) locationId: string;
  @Matches(/^\d+$/) bookId: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(1000000) quantity: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class PaymentTermDto {
  @Type(() => Number) @IsInt() @Min(1, { message: 'Muddat 1–120 kun oralig‘ida bo‘lsin.' }) @Max(120, { message: 'Muddat 1–120 kun oralig‘ida bo‘lsin.' }) days: number;
}
