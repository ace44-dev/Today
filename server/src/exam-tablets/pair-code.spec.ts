import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { generatePairCode } from './exam-tablets.service.js';
import { AuthService } from '../auth/auth.service.js';

describe('generatePairCode', () => {
  it('makes 8 characters from the unambiguous alphabet and does not repeat', () => {
    const codes = Array.from({ length: 200 }, () => generatePairCode());
    for (const code of codes) expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);
    expect(new Set(codes).size).toBe(200);
  });
});

describe('AuthService.pairTablet', () => {
  const tabletUser = { id: 21, email: 'planshet@today.local', role: 'tablet', filialId: 1, isActive: true, fullName: 'Planshet', position: null, branchName: null, subject: null, avatarUrl: null, lastLoginAt: null };

  function service(claim: unknown[], user: unknown = tabletUser) {
    const query = vi.fn(async () => claim);
    const repo = { manager: { query }, findOne: vi.fn(async () => user), save: vi.fn(async (value: unknown) => value) };
    const jwt = { signAsync: vi.fn(async () => 'jwt-token') };
    return { svc: new AuthService(repo as never, jwt as never), query, repo, jwt };
  }

  it('signs the filial tablet account in and normalizes the typed code', async () => {
    const { svc, query, repo } = service([{ filialId: 1 }]);
    const session = await svc.pairTablet({ code: 'k7mp-4qx2' });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('used_at IS NULL'), ['K7MP4QX2']);
    expect(repo.findOne).toHaveBeenCalledWith({ where: { role: 'tablet', filialId: 1, isActive: true }, order: { id: 'ASC' } });
    expect(session.accessToken).toBe('jwt-token');
    expect(session.user.role).toBe('tablet');
  });

  it('rejects an unknown, used or expired code (nothing claimed)', async () => {
    const { svc, repo } = service([]);
    await expect(svc.pairTablet({ code: 'ZZZZ-ZZZZ' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repo.findOne).not.toHaveBeenCalled();
  });

  it('rejects a too-short code without touching the database', async () => {
    const { svc, query } = service([{ filialId: 1 }]);
    await expect(svc.pairTablet({ code: 'AB-12' })).rejects.toBeInstanceOf(UnauthorizedException);
    expect(query).not.toHaveBeenCalled();
  });

  it('says clearly when the filial has no tablet account', async () => {
    const { svc } = service([{ filialId: 2 }], null);
    await expect(svc.pairTablet({ code: 'ABCD-EFGH' })).rejects.toThrow(/planşet hisobi yöq/);
  });
});
