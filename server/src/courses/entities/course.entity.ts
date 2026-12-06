import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { CourseSchedule } from "./course-schedule.entity.js";
import type { Relation } from 'typeorm';

@Entity("courses")
@Index("IDX_courses_active", ["isActive"])
export class Course {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: "varchar", length: 150 })
  title: string;

  @Column({ type: "varchar", length: 180, unique: true })
  slug: string;

  @Column({ type: "text" })
  description: string;

  @Column({ type: "varchar", length: 100 })
  category: string;

  @Column({ type: "numeric", precision: 12, scale: 2 })
  price: string;

  @Column({ name: "duration_weeks", type: "integer" })
  durationWeeks: number;

  @Column({ name: "image_url", type: "text", nullable: true })
  imageUrl: string | null;

  @Column({ name: "is_active", type: "boolean", default: true })
  isActive: boolean;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;

  @OneToMany(() => CourseSchedule, (schedule) => schedule.course)
schedules: Relation<CourseSchedule[]>;
}
