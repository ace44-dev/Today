import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Ochiq ariza shakli (login talab qilinmaydi). */
export class ApplyDto {
  @Transform(trim) @IsString() @MinLength(5, { message: 'Ism-familiyangizni to‘liq yozing' }) @MaxLength(160)
  fullName: string;

  @Transform(trim) @IsString() @MaxLength(30)
  phone: string;

  @Type(() => Number) @IsInt()
  filialId: number;

  @IsOptional() @Type(() => Number) @IsInt()
  departmentId?: number;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Tug‘ilgan sana noto‘g‘ri' })
  birthDate?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(200)
  education?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(1500)
  experience?: string;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(1500)
  about?: string;

  /** Yashirin maydon: faqat bot to'ldiradi. */
  @IsOptional() @IsString() @MaxLength(200)
  website?: string;
}

export class UpdateApplicationDto {
  @IsOptional() @IsIn(['new', 'review', 'rejected'])
  status?: 'new' | 'review' | 'rejected';

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  note?: string;
}
