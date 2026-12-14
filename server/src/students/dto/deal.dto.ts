import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DealDecisionDto {
  @IsIn(['agreed', 'declined'])
  decision: 'agreed' | 'declined';

  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
