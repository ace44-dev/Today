import { describe, expect, it } from 'vitest';
import { ROLE_POSITIONS, positionKey, splitFullName, syncRoles } from './hr-sync-logic.js';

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
  it("lavozim nomi alifbo farqidan qat'i nazar bir xil kalitga tushadi", () => {
    expect(positionKey('Moliyaçi')).toBe(positionKey('Moliyachi'));
    expect(positionKey('Imtihonçi')).toBe(positionKey('imtihonchi'));
    expect(positionKey('Yordamçi ö‘qituvçi')).toBe(positionKey("Yordamchi o'qituvchi"));
    expect(positionKey('  Servis   menejeri ')).toBe(positionKey('servis menejeri'));
    expect(positionKey('Moliyachi')).not.toBe(positionKey('Omborchi'));
  });

  it('menejer va bosh menejer aniq lavozimga, superadmin Yoshulliga tushadi', () => {
    expect(ROLE_POSITIONS.manager.position).toBe('Servis menejeri');
    expect(ROLE_POSITIONS.head_manager.position).toBe('Bosh menejer');
    expect(ROLE_POSITIONS.superadmin.position).toBe('Yoshulli');
  });
});
