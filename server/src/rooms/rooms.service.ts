import { writeFilial } from '../filials/current-filial.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { CABIN_MAX } from '../makeups/support-logic.js';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DataSource, QueryFailedError } from 'typeorm';

export class CreateRoomDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  capacity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsBoolean()
  isCabin?: boolean;
}

export class UpdateRoomDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  capacity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  isCabin?: boolean;
}

const SELECT = `
  SELECT r.id, r.name, r.capacity, r.note, r.is_active AS "isActive", r.is_cabin AS "isCabin",
         (SELECT COUNT(*)::int FROM groups g
          WHERE g.room_id = r.id AND g.is_active) AS "groupCount"
  FROM rooms r`;

@Injectable()
export class RoomsService {
  constructor(private readonly dataSource: DataSource) {}

  list(scope: FilialScope) {
    return this.dataSource.query(`${SELECT} WHERE r.filial_id = ANY($1::int[]) ORDER BY r.is_active DESC, r.name`, [scope.ids]);
  }

  private async findOne(id: number) {
    const rows = await this.dataSource.query(`${SELECT} WHERE r.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Xona topilmadi.');
    return rows[0];
  }

  private rethrow(error: unknown): never {
    if (
      error instanceof QueryFailedError &&
      (error as QueryFailedError & { driverError?: { code?: string } })
        .driverError?.code === '23505'
    ) {
      throw new ConflictException('Bu nomli xona mavjud.');
    }
    throw error;
  }

  /** Support kabinasi 5 o'quvchigacha (xalqaro standart bo'yicha individual dars). */
  private checkCabin(isCabin: boolean, capacity: number) {
    if (isCabin && capacity > CABIN_MAX) throw new BadRequestException(`Support kabinasi köpi bilan ${CABIN_MAX} öquvçiga möljallanadi.`);
  }

  async create(dto: CreateRoomDto, scope: FilialScope) {
    const isCabin = dto.isCabin ?? false;
    const capacity = dto.capacity ?? (isCabin ? CABIN_MAX : 20);
    this.checkCabin(isCabin, capacity);
    try {
      const rows = await this.dataSource.query(
        `INSERT INTO rooms (name, capacity, note, filial_id, is_cabin) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [dto.name.trim(), capacity, dto.note?.trim() ?? '', writeFilial(scope), isCabin],
      );
      return this.findOne(rows[0].id);
    } catch (error) {
      this.rethrow(error);
    }
  }

  async update(id: number, dto: UpdateRoomDto) {
    const current = await this.findOne(id);
    const isCabin = dto.isCabin ?? (current.isCabin as boolean);
    this.checkCabin(isCabin, dto.capacity ?? (current.capacity as number));
    try {
      await this.dataSource.query(
        `UPDATE rooms SET name = $2, capacity = $3, note = $4, is_active = $5, is_cabin = $6
         WHERE id = $1`,
        [
          id,
          dto.name?.trim() ?? current.name,
          dto.capacity ?? current.capacity,
          dto.note?.trim() ?? current.note,
          dto.isActive ?? current.isActive,
          isCabin,
        ],
      );
    } catch (error) {
      this.rethrow(error);
    }
    return this.findOne(id);
  }
}
