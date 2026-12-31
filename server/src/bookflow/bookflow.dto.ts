import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested,
} from 'class-validator';

export class LineDto {
  @Matches(/^\d+$/, { message: 'Kitob notöğri.' }) bookId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) quantity: number;
}

/** Qabulda sanalgan son (0 ham bo'lishi mumkin: hech narsa kelmagan). */
export class ReceivedLineDto {
  @Matches(/^\d+$/, { message: 'Kitob notöğri.' }) bookId: string;
  @Type(() => Number) @IsInt({ message: 'Son butun bölsin.' }) @Min(0, { message: 'Son manfiy bölmasin.' }) @Max(100000) quantity: number;
}

/** Qabul: `lines` berilmasa hammasi to'liq keldi. Kamomadda `note` (sabab) shart. */
export class ReceiveDto {
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ReceivedLineDto) lines?: ReceivedLineDto[];
  @IsOptional() @IsString() @MaxLength(300) note?: string;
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
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tölov muddatini kiriting.' }) dueDate: string;
}

const money = () => [Type(() => Number), IsNumber({ maxDecimalPlaces: 2 }, { message: 'Summa notöğri.' }), Max(1_000_000_000_000)];

/** Ombor mudiri: filial shuncha pul topshirdi. */
export class RecordPaymentDto {
  @IsString() @MaxLength(120) branchId: string;
  @apply(money()) @Min(0.01, { message: 'Summa 0 dan katta bölsin.' }) amount: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana notöğri.' }) paidOn?: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  /** Pulni kim oladi: ombor (standart), bosh moliyachi yoki filial moliyachisi. */
  @IsOptional() @IsIn(['warehouse', 'chief_accountant', 'accountant']) receiverKind?: 'warehouse' | 'chief_accountant' | 'accountant';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) receiverUserId?: number;
}

/** Oluvchi: "oldim" yoki "olmadim" (sababi bilan). */
export class DecidePaymentDto {
  @IsBoolean() accept: boolean;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

/** Filial: o'quvchi ilgari qisman to'lagan kitob uchun yana pul berdi. */
/** Ombor mudiri: nashriyotga shuncha to'ladi. */
export class SupplierPaymentDto {
  @apply(money()) @Min(0.01, { message: 'Summa 0 dan katta bölsin.' }) amount: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana notöğri.' }) paidOn?: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class CollectDto {
  @apply(money()) @Min(0.01, { message: 'Summa 0 dan katta bölsin.' }) amount: number;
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
  /** Mavjud o'quvchi (ixtiyoriy). Bo'lmasa `studentName` erkin yoziladi. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) studentId?: number;
  @IsString() @MinLength(2, { message: 'Öquvçi ismini kiriting.' }) @MaxLength(180) studentName: string;
  /** O'quvchidan olingan pul. Ko'rsatilmasa — to'liq narx. */
  @IsOptional() @apply(money()) @Min(0) paid?: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AdjustStockDto {
  @IsString() @MaxLength(120) locationId: string;
  @Matches(/^\d+$/) bookId: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(1000000) quantity: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class PaymentTermDto {
  @Type(() => Number) @IsInt() @Min(1, { message: 'Muddat 1–120 kun oraliğida bölsin.' }) @Max(120, { message: 'Muddat 1–120 kun oraliğida bölsin.' }) days: number;
}
