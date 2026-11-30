
import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Course } from './course.entity.js';
import type { Relation } from 'typeorm';

@Entity('course_schedules')
@Check('"day_of_week" BETWEEN 1 AND 7')
@Check('"end_time" > "start_time"')
export class CourseSchedule {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'course_id', type: 'integer' })
  courseId: number;

  @ManyToOne(
    'Course',
    'schedules',
    { onDelete: 'CASCADE' },
  )
  @JoinColumn({ name: 'course_id', referencedColumnName: 'id' })
  course: Relation<Course>;

  @Column({ name: 'day_of_week', type: 'smallint' })
  dayOfWeek: number;

  @Column({ name: 'start_time', type: 'time' })
  startTime: string;

  @Column({ name: 'end_time', type: 'time' })
  endTime: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  room: string | null;
}
