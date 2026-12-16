import { describe, expect, it } from 'vitest';
import { absenceContacts } from './absence-contacts.js';

describe('absenceContacts', () => {
  it('avval öquvçi, keyin ota, keyin ona; qöşimça raqamlar öz egasi ostida', () => {
    const contacts = absenceContacts({
      phone1: '+998 90 111 22 33', phone2: '', fatherPhone: '+998 91 222 33 44', motherPhone: '+998 93 333 44 55',
      fatherName: 'Karim', extra: { student: ['+998 90 000 00 01'], father: ['+998 91 000 00 02'], mother: [] },
    });
    expect(contacts.map((c) => c.label)).toEqual(['Özi', 'Özi', 'Ota (Karim)', 'Ota (Karim)', 'Ona']);
    expect(contacts[0].phone).toBe('+998 90 111 22 33');
  });

  it('bir xil raqam (probel va +998 farqi bilan) ikki marta çiqmaydi, böş raqamlar taşlanadi', () => {
    const contacts = absenceContacts({ phone1: '+998 90 111 22 33', phone2: '  ', fatherPhone: '901112233', motherPhone: null });
    expect(contacts).toHaveLength(1);
    expect(contacts[0].label).toBe('Özi');
  });

  it('raqam umuman yöq bölsa böş röyxat', () => {
    expect(absenceContacts({})).toEqual([]);
  });
});
