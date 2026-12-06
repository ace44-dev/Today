import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { Roles, type AppRole } from '../roles.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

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
