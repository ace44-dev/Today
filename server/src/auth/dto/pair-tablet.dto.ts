import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class PairTabletDto {
  /** Imtihonchi ko'rsatgan bir martalik kod (`K7MP-4QX2` yoki `K7MP4QX2`). */
  @IsString({ message: 'Kodni kiriting.' })
  @IsNotEmpty({ message: 'Kodni kiriting.' })
  @MinLength(8, { message: 'Kod kamida 8 belgidan iborat.' })
  @MaxLength(12, { message: 'Kod juda uzun.' })
  code: string;
}
