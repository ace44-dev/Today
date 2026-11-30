import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateStudentIntakeDto } from './dto/create-student-intake.dto.js';
import { StudentIntake } from './entities/student-intake.entity.js';
import { CreateStudentTestResultDto } from './dto/create-student-test-result.dto.js';

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(StudentIntake)
    private readonly studentIntakes: Repository<StudentIntake>,
  ) {}

  async create(dto: CreateStudentIntakeDto) {
    const intake = this.studentIntakes.create({
      fullName: dto.full_name.trim(),
      phone1: dto.phone1.trim(),
      phone2: dto.phone2?.trim() ?? '',
      birthDate: dto.birth_date?.trim() ?? '',
      district: dto.district?.trim() ?? '',
      mahalla: dto.mahalla?.trim() ?? '',
      street: dto.street?.trim() ?? '',
      houseNo: dto.house_no?.trim() ?? '',
      school: dto.school?.trim() ?? '',
      grade: dto.grade?.trim() ?? '',
      fatherName: dto.father_name?.trim() ?? '',
      fatherJob: dto.father_job?.trim() ?? '',
      fatherPhone: dto.father_phone?.trim() ?? '',
      motherName: dto.mother_name?.trim() ?? '',
      motherJob: dto.mother_job?.trim() ?? '',
      motherPhone: dto.mother_phone?.trim() ?? '',
      subjects: dto.subjects.map((subject) => subject.trim()).filter(Boolean),
      medium: dto.medium?.trim() ?? '',
      goal: dto.goal?.trim() ?? '',
      source: dto.source?.trim() ?? '',
      consent: dto.consent,
    });

    await this.studentIntakes.save(intake);
    return { id: intake.id, saved: true };
  }

  async saveTestResult(id: string, dto: CreateStudentTestResultDto) {
    if (dto.score > dto.total) {
      throw new BadRequestException('Test score cannot exceed the number of answers.');
    }

    const intake = await this.studentIntakes.findOneBy({ id });
    if (!intake) throw new NotFoundException('Student intake not found.');

    intake.testResults = [
      ...(intake.testResults ?? []).filter(
        (result) => result.subject !== dto.subject.trim(),
      ),
      {
        subject: dto.subject.trim(),
        score: dto.score,
        total: dto.total,
        reached_level: dto.reached_level,
        completed_at: new Date().toISOString(),
      },
    ];
    await this.studentIntakes.save(intake);
    return { saved: true };
  }
}
