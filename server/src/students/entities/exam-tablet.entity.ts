import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('exam_tablets')
export class ExamTablet {
  @PrimaryColumn({ name: 'tablet_number', type: 'smallint' })
  tabletNumber: number;

  @Column({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt: Date;
}
