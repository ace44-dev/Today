import { PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const ORDER_STATUSES = [
  'new',
  'accepted',
  'printing',
  'ready',
  'delivering',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export class CreateBookDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  grade?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5000)
  pages?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  /** O'quvchiga sotish narxi (bir nusxa). Bo'sh bo'lsa olish narxiga teng hisoblanadi. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  salePrice?: number;

  /** Nashriyotdan olish narxi (bir nusxa). Buyurtma berilganda shu narx qayd etiladi. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  price?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;

  /** Yuklangan muqova (`/uploads/...`); bo'sh qator — muqovani olib tashlash. */
  @IsOptional()
  @Matches(/^(\/uploads\/[\w.-]+)?$/, { message: 'Muqova manzili notöğri. Avval rasmni yuklang.' })
  coverImage?: string;

  /** Yuklangan PDF (`/uploads/...`); bo'sh qator — faylni olib tashlash. */
  @IsOptional()
  @Matches(/^(\/uploads\/[\w.-]+)?$/, { message: 'Fayl manzili notöğri. Avval faylni yuklang.' })
  fileUrl?: string;
}

export class UpdateBookDto extends PartialType(CreateBookDto) {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class OrderItemInputDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  bookId: number;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  quantity: number;
}

export class CreateOrderDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items: OrderItemInputDto[];

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;

  /** Buyurtma kimning nomidan (o'quvchi). Ixtiyoriy. */
  @IsOptional()
  @IsString()
  @MaxLength(180)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  customerPhone?: string;

  /** Filial. Berilmasa markaz nomi qo'yiladi. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  branch?: string;
}

export class ChangeStatusDto {
  @IsIn(ORDER_STATUSES)
  status: OrderStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class PriceItemDto {
  @Type(() => Number)
  @IsInt()
  @Min(1)
  itemId: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  unitPrice: number;
}

export class PricingDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PriceItemDto)
  items: PriceItemDto[];
}

export class PaymentDto {
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100_000_000_000)
  paidAmount: number;
}
