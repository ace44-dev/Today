import type { FilialScope } from './filial-scope.js';

/**
 * Xodim (users jadvali) so'rov ko'radigan filiallardami: asosiy filiali yoki (yurist) biriktirilgan filiallaridan biri.
 * Markaziy rollar (filialsiz) faqat superadmin bir nechta filialni "Barchasi" rejimida ko'rganda qo'shiladi.
 * `p` — `ANY($n::int[])` ga beriladigan parametr (`$n`), `scope.ids` shu parametrga yoziladi.
 */
export function userInScope(alias: string, p: string, scope: FilialScope): string {
  const own = `(${alias}.filial_id = ANY(${p}::int[]) OR EXISTS (SELECT 1 FROM user_filials uf WHERE uf.user_id = ${alias}.id AND uf.filial_id = ANY(${p}::int[])))`;
  return scope.all && scope.allowed.length > 1 ? `(${own} OR ${alias}.filial_id IS NULL)` : own;
}
