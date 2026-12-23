import { Type } from 'class-transformer';
import { IsNumber, IsOptional, Max, Min } from 'class-validator';

/** Kirish/chiqish so'rovi (multipart): selfi fayl alohida, koordinata matn sifatida keladi. */
export class MarkBodyDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(-90) @Max(90)
  lat?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(-180) @Max(180)
  lng?: number;

  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100000)
  accuracy?: number;
}
