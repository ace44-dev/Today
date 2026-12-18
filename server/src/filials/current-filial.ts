import { BadRequestException, createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';
import type { FilialScope } from './filial-scope.js';

/** Hech qanday filial ko'rinmaydi (token filialsiz yoki tekshiruv o'tmagan bo'lsa xavfsiz holat). */
export const NO_FILIAL: FilialScope = { ids: [], allowed: [], all: false, writeId: null };

/** Controller parametri: so'rov ko'radigan filiallar (`JwtAuthGuard` to'ldiradi). */
export const CurrentFilial = createParamDecorator((_data: unknown, context: ExecutionContext): FilialScope => {
  return context.switchToHttp().getRequest<AuthenticatedRequest>().filial ?? NO_FILIAL;
});

/** Yangi yozuv yoziladigan filial: aniq bitta bo'lishi shart (bir nechtasi ko'rinib turgan bo'lsa filial tanlash so'raladi). */
export function writeFilial(scope: FilialScope): number {
  if (scope.writeId === null) throw new BadRequestException('Filialni tanlang: yuqoridagi filial tanlagichidan bitta filialni belgilang.');
  return scope.writeId;
}
