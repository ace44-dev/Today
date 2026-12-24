import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { Roles, type AppRole } from '../roles.js';
import { JwtAuthGuard, staffSessionValid } from './jwt-auth.guard.js';

const jwt = new JwtService({ secret: 'x'.repeat(64) });
const guard = new JwtAuthGuard(jwt, new Reflector());

class AdminOnly {
  handle() {}
}
class Shared {
  @Roles('superadmin', 'manager')
  handle() {}
}

function contextFor(target: new () => { handle(): void }, authorization?: string) {
  const request: { headers: Record<string, string>; user?: unknown } = {
    headers: authorization ? { authorization } : {},
  };
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => target.prototype.handle,
    getClass: () => target,
  } as unknown as ExecutionContext;
  return { context, request };
}

const tokenFor = (role: AppRole) => jwt.signAsync({ sub: 1, email: 'a@b.uz', role });

describe('JwtAuthGuard', () => {
  it('rejects requests without a bearer token', async () => {
    await expect(guard.canActivate(contextFor(Shared).context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token signed with another secret', async () => {
    const forged = await new JwtService({ secret: 'y'.repeat(64) }).signAsync({ sub: 1, email: 'a@b.uz', role: 'superadmin' });
    await expect(guard.canActivate(contextFor(Shared, `Bearer ${forged}`).context)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('allows a listed role and attaches the user', async () => {
    const { context, request } = contextFor(Shared, `Bearer ${await tokenFor('manager')}`);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toMatchObject({ role: 'manager' });
  });

  it('forbids a role that is not listed', async () => {
    const { context } = contextFor(Shared, `Bearer ${await tokenFor('publisher')}`);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('defaults to admin-only when no roles are declared', async () => {
    await expect(guard.canActivate(contextFor(AdminOnly, `Bearer ${await tokenFor('superadmin')}`).context)).resolves.toBe(true);
    await expect(guard.canActivate(contextFor(AdminOnly, `Bearer ${await tokenFor('manager')}`).context)).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('staff session revocation', () => {
  const active = { isActive: true, role: 'manager', passwordChangedAt: null };
  const db = (row: unknown) => ({ query: async () => (row ? [row] : []) }) as never;
  const guardWith = (row: unknown) => new JwtAuthGuard(jwt, new Reflector(), undefined, db(row));

  it('accepts an active user with the same role', () => {
    expect(staffSessionValid({ role: 'manager', iat: 100 }, active)).toBe(true);
  });

  it('rejects a deactivated, deleted or re-roled user', () => {
    expect(staffSessionValid({ role: 'manager', iat: 100 }, { ...active, isActive: false })).toBe(false);
    expect(staffSessionValid({ role: 'manager', iat: 100 }, undefined)).toBe(false);
    expect(staffSessionValid({ role: 'manager', iat: 100 }, { ...active, role: 'teacher' })).toBe(false);
  });

  it('rejects tokens issued before the password changed, keeps ones issued after', () => {
    const changed = { ...active, passwordChangedAt: new Date(200_000) };
    expect(staffSessionValid({ role: 'manager', iat: 199 }, changed)).toBe(false);
    expect(staffSessionValid({ role: 'manager', iat: 200 }, changed)).toBe(true);
  });

  it('guard answers 401 for a blocked staff member', async () => {
    const { context } = contextFor(Shared, `Bearer ${await tokenFor('manager')}`);
    await expect(guardWith({ ...active, isActive: false }).canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException);
    const ok = contextFor(Shared, `Bearer ${await tokenFor('manager')}`);
    await expect(guardWith(active).canActivate(ok.context)).resolves.toBe(true);
  });
});
