import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { QueryFailedError, Repository } from "typeorm";
import { UploadsService } from "../uploads/uploads.service.js";
import { Course } from "./entities/course.entity.js";
import { CreateCourseDto } from "./dto/create-course.dto.js";
import { UpdateCourseDto } from "./dto/update-course.dto.js";

@Injectable()
export class CoursesService {
  constructor(
    @InjectRepository(Course)
    private readonly courseRepository: Repository<Course>,
    private readonly uploads: UploadsService,
  ) {}

  async findAll(): Promise<Course[]> {
    return this.courseRepository.find({
      where: { isActive: true },
      order: { createdAt: "DESC" },
    });
  }

  findAllForAdmin(): Promise<Course[]> {
    return this.courseRepository.find({ order: { createdAt: "DESC" } });
  }

  async findOne(id: number): Promise<Course> {
    const course = await this.courseRepository.findOne({
      where: { id },
    });

    if (!course) {
      throw new NotFoundException(`ID ${id} bo'yicha kurs topilmadi`);
    }

    return course;
  }

  async create(dto: CreateCourseDto): Promise<Course> {
    const course = this.courseRepository.create({
      title: dto.title,
      slug: dto.slug,
      description: dto.description,
      category: dto.category,
      price: String(dto.price),
      durationWeeks: dto.durationWeeks,
      isActive: dto.isActive ?? true,
      imageUrl: dto.imageUrl || null,
    });

    try {
      return await this.courseRepository.save(course);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code?: string } })
          .driverError?.code === "23505"
      ) {
        throw new ConflictException("Bu slug bilan kurs avvaldan mavjud");
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateCourseDto): Promise<Course> {
    const course = await this.findOne(id);
    const previousImage = course.imageUrl;
    Object.assign(course, dto, dto.imageUrl === undefined ? {} : { imageUrl: dto.imageUrl || null });

    try {
      const saved = await this.courseRepository.save(course);
      if (previousImage !== saved.imageUrl) await this.uploads.remove(previousImage);
      return saved;
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error as QueryFailedError & { driverError?: { code: string } })
          .driverError?.code === "23505"
      ) {
        throw new ConflictException("Bu slug bilan kurs avvaldan mavjud");
      }
      throw error;
    }
  }

  async remove(id: number): Promise<{ message: string }> {
    const course = await this.findOne(id);

    course.isActive = false;

    await this.courseRepository.save(course);

    return {
      message: "Kurs faol bo'lmagan holatga o'tkazildi",
    };
  }
}
