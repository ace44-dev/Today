import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Lavozim anketasi: javoblar `vacancy-forms.ts` dagi savollar bo'yicha serverda tekshiriladi. */
export class VacancyApplyDto {
  @IsString() @MaxLength(30) position: string;
  @IsObject() answers: Record<string, unknown>;
  /** QR koddagi filial (bo'lsa filial savoli so'ralmaydi). */
  @IsOptional() @Type(() => Number) @IsInt() lockedFilialId?: number;
  /** Yashirin maydon: faqat bot to'ldiradi. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

export class UpdateApplicationDto {
  @IsOptional() @IsIn(['new', 'review', 'rejected'])
  status?: 'new' | 'review' | 'rejected';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  note?: string;
}
