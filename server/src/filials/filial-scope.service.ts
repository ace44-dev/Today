import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { JwtPayload } from '../auth/guards/jwt-auth.guard.js';
import { buildScope, isBranchHeadRole, isCentralRole, isMultiFilialRole, type FilialScope } from './filial-scope.js';

const TTL_MS = 30_000;

/** Foydalanuvchining ruxsat etilgan filiallarini bazadan oladi (30 soniya kesh) va so'rovdagi tanlovni tekshiradi. */
@Injectable()
export class FilialScopeService {
  private cache = new Map<number, { at: number; ids: number[] }>();

  constructor(private readonly dataSource: DataSource) {}

  /** Xodim filiali yoki roli o'zgarganda keshni tozalaydi. */
  invalidate(userId?: number) {
    if (userId === undefined) this.cache.clear();
    else this.cache.delete(userId);
  }

  async allowedIds(user: Pick<JwtPayload, 'sub' | 'role'>): Promise<number[]> {
    const hit = this.cache.get(user.sub);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.ids;
    let rows: { id: number }[];
    if (isCentralRole(user.role)) {
      rows = await this.dataSource.query(`SELECT id FROM filials WHERE is_active ORDER BY id`);
    } else if (isMultiFilialRole(user.role)) {
      rows = await this.dataSource.query(
        `SELECT f.id FROM user_filials uf JOIN filials f ON f.id = uf.filial_id WHERE uf.user_id = $1 AND f.is_active ORDER BY f.id`,
        [user.sub],
      );
    } else {
      rows = await this.dataSource.query(
        `SELECT f.id FROM users u JOIN filials f ON f.id = u.filial_id WHERE u.id = $1 AND f.is_active`,
        [user.sub],
      );
    }
    // Eski (filialga biriktirilmagan) bosh menejer / bosh moliyachi hisoblari hamma filialni ko'rishda davom etadi.
    if (!rows.length && isBranchHeadRole(user.role)) {
      const [self] = await this.dataSource.query(`SELECT filial_id FROM users WHERE id = $1`, [user.sub]);
      if (self && self.filial_id === null) rows = await this.dataSource.query(`SELECT id FROM filials WHERE is_active ORDER BY id`);
    }
    const ids = rows.map((row) => Number(row.id));
    this.cache.set(user.sub, { at: Date.now(), ids });
    return ids;
  }

  /** So'rov uchun filial doirasi: `X-Filial` sarlavhasi (`all` yoki filial id). */
  async forRequest(user: Pick<JwtPayload, 'sub' | 'role'>, header: string | undefined): Promise<FilialScope> {
    return buildScope(await this.allowedIds(user), header);
  }
}
