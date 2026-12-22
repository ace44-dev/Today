import { ArrayMaxSize, ArrayMinSize, IsArray } from 'class-validator';

/** Excel köriş tasdiqlangach yuboriladigan qatorlar. Har biri serverda `CreateStudentIntakeDto` bilan qayta tekshiriladi. */
export class ImportCommitDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  rows: Record<string, unknown>[];
}
