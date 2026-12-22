import { IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { MAX_PRICE } from '../deal-pricing.js';

export class DealDecisionDto {
  @IsIn(['agreed', 'declined'])
  decision: 'agreed' | 'declined';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  /** Faqat "kelishildi" uchun majburiy: kelishilgan oylik narx (chegirmagacha), so'mda. */
  @IsOptional() @IsInt() @Min(1) @Max(MAX_PRICE)
  price?: number;

  @IsOptional() @IsIn(['percent', 'sum'])
  discountType?: 'percent' | 'sum';

  @IsOptional() @IsNumber() @Min(0) @Max(MAX_PRICE)
  discountValue?: number;

  /** Dars boshlanadigan sana, `YYYY-MM-DD`. */
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate?: string;

  @IsOptional() @IsInt() @Min(0) @Max(MAX_PRICE)
  firstMonth?: number;
}

/** Suhbatda o'quvchi ma'lumoti noto'g'ri bo'lib çiqsa: sabab majburiy. */
export class DataWrongDto {
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  note: string;
}
