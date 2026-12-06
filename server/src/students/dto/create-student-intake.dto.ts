import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
/** CEFR (skill) testi faqat shu fanlar uchun beriladi. */
export const CEFR_SUBJECTS = ['Ingliz tili', 'IELTS'];
const TIME_SLOTS = [
  'Ertalab (08:00–12:00)',
  'Tushdan keyin (12:00–17:00)',
  'Kechqurun (17:00–21:00)',
  'Dam olish kunlari',
];
const VALID_GRADES = [
  ...Array.from({ length: 11 }, (_, index) => `${index + 1}-sinf`),
  'Tayyorlov sinfi',
  'Maktabni tamomlagan',
  'Talaba',
];
const KHOREZM_DISTRICTS = [
  'Urganch shahri', 'Xiva shahri', 'Bog‘ot tumani', 'Gurlan tumani',
  'Qo‘shko‘pir tumani', 'Urganch tumani', 'Xazorasp tumani',
  'Tuproqqal’a tumani', 'Xonqa tumani', 'Xiva tumani', 'Shovot tumani',
  'Yangiariq tumani', 'Yangibozor tumani',
];

export class CreateStudentIntakeDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\+998 \d{2} \d{3} \d{2} \d{2}$/)
  @MaxLength(40)
  phone1: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\+998 \d{2} \d{3} \d{2} \d{2}$/)
  @MaxLength(40)
  phone2: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  birth_date: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(KHOREZM_DISTRICTS)
  @MaxLength(150)
  district: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  mahalla: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  street: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  house_no: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  school: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(VALID_GRADES)
  @MaxLength(80)
  grade: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  father_name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  father_job: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\+998 \d{2} \d{3} \d{2} \d{2}$/)
  @MaxLength(40)
  father_phone: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  mother_name: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  mother_job: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/^\+998 \d{2} \d{3} \d{2} \d{2}$/)
  @MaxLength(40)
  mother_phone: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  subjects: string[];

  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  medium: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  goal: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  source: string;

  @IsBoolean()
  @Equals(true)
  consent: boolean;

  /** O'quvchi o'zini shu CEFR darajasida deydi (faqat ingliz tili / IELTS uchun). */
  @IsOptional()
  @IsIn(CEFR_LEVELS)
  claimed_cefr?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsIn(TIME_SLOTS, { each: true })
  preferred_times?: string[];
}
