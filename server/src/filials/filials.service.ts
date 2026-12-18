import { branchSlug } from '../bookflow/bookflow.service.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DataSource } from 'typeorm';
import { FilialScopeService } from './filial-scope.service.js';

export class CreateFilialDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;
}

export class UpdateFilialDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Guruh imtihonlari shu filialda o'tadi (imtihon planshetlari faqat shunday filialda bo'ladi). */
  @IsOptional()
  @IsBoolean()
  hostsExams?: boolean;
}

const FILIAL_SELECT = `
  SELECT f.id, f.name, f.address, f.is_active AS "isActive", f.hosts_exams AS "hostsExams",
         (SELECT count(*)::int FROM users u WHERE u.filial_id = f.id AND u.is_active) AS "staffCount",
         (SELECT count(*)::int FROM user_filials uf JOIN users u ON u.id = uf.user_id WHERE uf.filial_id = f.id AND u.is_active) AS "lawyerCount",
         (SELECT count(*)::int FROM school_groups g WHERE g.filial_id = f.id) AS "groupCount"
  FROM filials f`;

@Injectable()
export class FilialsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: FilialScopeService,
  ) {}

  /** Foydalanuvchi ko'ra oladigan filiallar (sarlavha tanlagichi uchun). */
  async mine(user: { sub: number; role: string }) {
    const ids = await this.scope.allowedIds(user as never);
    if (!ids.length) return [];
    return this.dataSource.query(`SELECT id, name FROM filials WHERE id = ANY($1::int[]) ORDER BY id`, [ids]);
  }

  /** Hamma filial (xodim biriktirish va filiallar sahifasi uchun), faqat superadmin. */
  list() {
    return this.dataSource.query(`${FILIAL_SELECT} ORDER BY f.id`);
  }

  async create(dto: CreateFilialDto) {
    const name = dto.name.trim();
    if (name.length < 2) throw new BadRequestException('Filial nomi kamida 2 ta belgi bölişi kerak.');
    const [school] = await this.dataSource.query(`SELECT id FROM schools ORDER BY id LIMIT 1`);
    if (!school) throw new BadRequestException('Maktab yozuvi topilmadi.');
    const [dup] = await this.dataSource.query(`SELECT 1 FROM filials WHERE lower(name) = lower($1)`, [name]);
    if (dup) throw new ConflictException('Bu nomli filial mavjud.');
    const bookKey = await this.freeBookKey(name);
    const [row] = await this.dataSource.query(
      `INSERT INTO filials (school_id, name, address, book_key) VALUES ($1, $2, $3, $4) RETURNING id`,
      [school.id, name, dto.address?.trim() || null, bookKey],
    );
    this.scope.invalidate();
    return this.get(row.id);
  }

  async update(id: number, dto: UpdateFilialDto) {
    const current = await this.get(id);
    const name = dto.name !== undefined ? dto.name.trim() : current.name;
    if (name.length < 2) throw new BadRequestException('Filial nomi kamida 2 ta belgi bölişi kerak.');
    const [dup] = await this.dataSource.query(`SELECT 1 FROM filials WHERE lower(name) = lower($1) AND id <> $2`, [name, id]);
    if (dup) throw new ConflictException('Bu nomli filial mavjud.');
    const isActive = dto.isActive ?? current.isActive;
    if (!isActive && current.isActive) {
      const active = Number(current.staffCount) + Number(current.lawyerCount);
      if (active > 0) {
        throw new BadRequestException('Filialda faol xodim bor. Avval xodimlarni boshqa filialga o‘tkazing.');
      }
      const [others] = await this.dataSource.query(`SELECT count(*)::int AS n FROM filials WHERE is_active AND id <> $1`, [id]);
      if (!others.n) throw new BadRequestException('Oxirgi faol filialni o‘chirib bö‘lmaydi.');
    }
    const address = dto.address !== undefined ? dto.address.trim() || null : current.address;
    const hostsExams = dto.hostsExams ?? current.hostsExams;
    if (!hostsExams && current.hostsExams) {
      const [tablets] = await this.dataSource.query(`SELECT count(*)::int AS n FROM exam_tablets WHERE filial_id = $1 AND kind = 'imtihon'`, [id]);
      if (tablets.n) throw new BadRequestException('Bu filialda imtihon planşetlari bor. Avval ularni öçiring.');
    }
    await this.dataSource.transaction(async (manager) => {
      await manager.query(`UPDATE filials SET name = $2, address = $3, is_active = $4, hosts_exams = $5 WHERE id = $1`, [id, name, address, isActive, hostsExams]);
      if (name !== current.name) {
        // Kitob bo'limi kaliti o'zgarmaydi, faqat ko'rinadigan nomlar yangilanadi.
        await manager.query(`UPDATE users SET branch_name = $2 WHERE role = 'branch' AND filial_id = $1`, [id, `${name} filiali`]);
        await manager.query(`UPDATE bf_requests SET branch_name = $2 WHERE branch_id = (SELECT book_key FROM filials WHERE id = $1)`, [id, `${name} filiali`]);
      }
    });
    this.scope.invalidate();
    return this.get(id);
  }

  /** Kitob bo'limi uchun noyob kalit: `nom-filiali`, band bo'lsa raqam qo'shiladi. */
  private async freeBookKey(name: string): Promise<string> {
    const base = branchSlug(`${name} filiali`);
    for (let n = 1; n < 100; n += 1) {
      const key = n === 1 ? base : `${base}-${n}`;
      const [used] = await this.dataSource.query(`SELECT 1 FROM filials WHERE book_key = $1`, [key]);
      if (!used) return key;
    }
    throw new ConflictException('Filial uchun kalit topilmadi.');
  }

  private async get(id: number) {
    const [row] = await this.dataSource.query(`${FILIAL_SELECT} WHERE f.id = $1`, [id]);
    if (!row) throw new NotFoundException('Filial topilmadi.');
    return row;
  }
}
