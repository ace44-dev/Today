import { IsIn, IsString } from 'class-validator';

export const applicationStatuses = [
  'new',
  'contacted',
  'accepted',
  'rejected',
] as const;

export class UpdateApplicationStatusDto {
  @IsString()
  @IsIn(applicationStatuses)
  status: (typeof applicationStatuses)[number];
}
