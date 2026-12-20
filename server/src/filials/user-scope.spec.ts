import { describe, expect, it } from 'vitest';
import { buildScope } from './filial-scope.js';
import { userInScope } from './user-scope.js';

describe('userInScope', () => {
  it('bitta filial tanlanganda markaziy (filialsiz) xodimlar qo\'shilmaydi', () => {
    const sql = userInScope('u', '$1', buildScope([1, 2], '2'));
    expect(sql).toContain('u.filial_id = ANY($1::int[])');
    expect(sql).toContain('user_filials');
    expect(sql).not.toContain('IS NULL');
  });

  it('bir nechta filial "Barchasi" rejimida markaziy xodimlar ham ko\'rinadi', () => {
    expect(userInScope('u', '$1', buildScope([1, 2], 'all'))).toContain('u.filial_id IS NULL');
  });

  it('bitta filiali bor xodim hech qachon filialsiz xodimlarni ko\'rmaydi', () => {
    expect(userInScope('u', '$1', buildScope([1], 'all'))).not.toContain('IS NULL');
  });
});
