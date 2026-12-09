import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateThreadDto {
  @IsIn(['general', 'legal']) kind: 'general' | 'legal';
  @IsString() @MinLength(3, { message: 'Mavzuni kiriting.' }) @MaxLength(200) subject: string;
  @IsString() @MinLength(5, { message: 'Xabar matnini yozing.' }) @MaxLength(5000) text: string;
}

export class PostDto {
  @IsString() @MinLength(1, { message: 'Xabar bo‘sh bo‘lmasligi kerak.' }) @MaxLength(5000) text: string;
}

export class ThreadStatusDto {
  @IsIn(['open', 'closed']) status: 'open' | 'closed';
}
