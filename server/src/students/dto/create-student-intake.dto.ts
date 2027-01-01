import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
/** CEFR (skill) testi faqat shu fanlar uchun beriladi. */
export const CEFR_SUBJECTS = ['Ingliz tili', 'IELTS'];
const TIME_SLOTS = [
  '07:00–09:00',
  '09:00–11:00',
  '11:00–13:00',
  '13:00–16:00',
  '16:00–18:00',
  '18:00–20:00',
];
const VALID_GRADES = [
  ...Array.from({ length: 11 }, (_, index) => `${index + 1}-sinf`),
  'Maktabni tamomlagan',
  'Talaba',
];
const KHOREZM_DISTRICTS = [
  'Urganç şahri', 'Xiva şahri', 'Boğot tumani', 'Gurlan tumani',
  'Qöşköpir tumani', 'Urganç tumani', 'Xazorasp tumani',
  'Tuproqqal’a tumani', 'Xonqa tumani', 'Xiva tumani', 'Şovot tumani',
  'Yangiariq tumani', 'Yangibozor tumani',
];
const PHONE = /^\+998 \d{2} \d{3} \d{2} \d{2}$/;
const MAX_EXTRA_PHONES = 10;

/** Anketa chala saqlanishi mumkin: maydon bo'sh bo'lsa tekshirilmaydi, to'lgan bo'lsa to'g'ri bo'lishi shart. */
const Filled = () => ValidateIf((_object, value) => value !== undefined && value !== null && value !== '');

export class CreateStudentIntakeDto {
  /** Yagona majburiy maydon: o'quvchini aniqlash uchun. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  full_name: string;

  /** Sotuvdan kelgan mijoz bo'lsa — lead raqami (anketa shu lead bilan aniq bog'lanadi). */
  @IsOptional()
  @IsInt()
  @Min(1)
  lead_id?: number;

  @Filled()
  @Matches(PHONE)
  phone1?: string;

  @Filled()
  @IsArray()
  @ArrayMaxSize(MAX_EXTRA_PHONES)
  @Matches(PHONE, { each: true })
  extra_phones?: string[];

  @Filled()
  @IsString()
  @MaxLength(40)
  birth_date?: string;

  @Filled()
  @IsIn(KHOREZM_DISTRICTS)
  district?: string;

  @Filled()
  @IsString()
  @MaxLength(150)
  mahalla?: string;

  @Filled()
  @IsString()
  @MaxLength(200)
  street?: string;

  @Filled()
  @IsString()
  @MaxLength(80)
  house_no?: string;

  /** Maktab yoki (talaba bo'lsa) universitet. */
  @Filled()
  @IsString()
  @MaxLength(200)
  school?: string;

  @Filled()
  @IsString()
  @MaxLength(200)
  faculty?: string;

  @Filled()
  @IsIn(VALID_GRADES)
  grade?: string;

  @Filled()
  @IsString()
  @MaxLength(200)
  father_name?: string;

  @Filled()
  @IsString()
  @MaxLength(200)
  father_job?: string;

  @Filled()
  @Matches(PHONE)
  father_phone?: string;

  @Filled()
  @IsArray()
  @ArrayMaxSize(MAX_EXTRA_PHONES)
  @Matches(PHONE, { each: true })
  father_extra_phones?: string[];

  @Filled()
  @IsString()
  @MaxLength(200)
  mother_name?: string;

  @Filled()
  @IsString()
  @MaxLength(200)
  mother_job?: string;

  @Filled()
  @Matches(PHONE)
  mother_phone?: string;

  @Filled()
  @IsArray()
  @ArrayMaxSize(MAX_EXTRA_PHONES)
  @Matches(PHONE, { each: true })
  mother_extra_phones?: string[];

  /** Tanlangan kurslar (kurslar katalogidan; nom servisda tekshiriladi). */
  @Filled()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  @MaxLength(150, { each: true })
  courses?: string[];

  @Filled()
  @IsString()
  @MaxLength(40)
  medium?: string;

  @Filled()
  @IsString()
  @MaxLength(100)
  source?: string;

  /** O'quvchi o'zini shu CEFR darajasida deydi (faqat ingliz tili / IELTS uchun). */
  @Filled()
  @IsIn(CEFR_LEVELS)
  claimed_cefr?: string;

  @Filled()
  @IsArray()
  @ArrayMaxSize(TIME_SLOTS.length)
  @IsIn(TIME_SLOTS, { each: true })
  preferred_times?: string[];

  /** Shaxsiy telefoni bormi (telefon qutisi uchun). Javob berilmasa null. */
  @IsOptional() @IsBoolean()
  has_phone?: boolean | null;

  /** Telefonni darsga olib keladimi. */
  @IsOptional() @IsBoolean()
  brings_phone?: boolean | null;
}
