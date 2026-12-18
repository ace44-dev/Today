import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class AssignFilialDto {
  @Type(() => Number) @IsInt() @Min(1) filialId: number;
}
