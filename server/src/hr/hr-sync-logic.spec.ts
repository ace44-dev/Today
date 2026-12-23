import { describe, expect, it } from 'vitest';
import { ROLE_POSITIONS, splitFullName, syncRoles } from './hr-sync-logic.js';

describe('hr-sync-logic', () => {
  it('ismni familiya, ism va otasining ismiga bo\'ladi', () => {
    expect(splitFullName('Karimov Ali Valiyevich')).toEqual({ lastName: 'Karimov', firstName: 'Ali', middleName: 'Valiyevich' });
    expect(splitFullName('  Karimov   Ali ')).toEqual({ lastName: 'Karimov', firstName: 'Ali', middleName: null });
    expect(splitFullName('menejer')).toEqual({ lastName: 'menejer', firstName: '-', middleName: null });
    expect(splitFullName('')).toEqual({ lastName: '-', firstName: '-', middleName: null });
  });
  it('tablet va nashriyot xodim hisoblanmaydi', () => {
    expect(syncRoles()).not.toContain('tablet');
    expect(syncRoles()).not.toContain('publisher');
    expect(ROLE_POSITIONS.teacher.position).toBe("O'qituvchi");
  });
});
