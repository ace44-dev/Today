import { Injectable } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { DataSource } from 'typeorm';

export class UpdateSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  centerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  defaultGroupCapacity?: number;
}

export interface AppSettings {
  centerName: string;
  phone: string;
  address: string;
  defaultGroupCapacity: number;
}

const DEFAULTS: AppSettings = {
  centerName: 'Today Ta’lim Markazi',
  phone: '',
  address: '',
  defaultGroupCapacity: 15,
};

@Injectable()
export class SettingsService {
  constructor(private readonly dataSource: DataSource) {}

  async get(): Promise<AppSettings> {
    const rows: { key: string; value: string }[] = await this.dataSource.query(
      `SELECT key, value FROM settings`,
    );
    const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    const capacity = Number(stored.defaultGroupCapacity);
    return {
      centerName: stored.centerName ?? DEFAULTS.centerName,
      phone: stored.phone ?? DEFAULTS.phone,
      address: stored.address ?? DEFAULTS.address,
      defaultGroupCapacity:
        Number.isInteger(capacity) && capacity > 0 ? capacity : DEFAULTS.defaultGroupCapacity,
    };
  }

  async update(dto: UpdateSettingsDto): Promise<AppSettings> {
    const entries = Object.entries(dto).filter(([, value]) => value !== undefined);
    for (const [key, value] of entries) {
      await this.dataSource.query(
        `INSERT INTO settings (key, value) VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key, typeof value === 'string' ? value.trim() : String(value)],
      );
    }
    return this.get();
  }
}
