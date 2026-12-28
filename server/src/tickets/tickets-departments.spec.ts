import { describe, expect, it } from 'vitest';
import { sendableDepartments } from './tickets.service.js';

describe('sendableDepartments: yuristga ishni faqat Yoshulli yo‘naltiradi', () => {
  it('Yoshulli hamma bo‘limga, yuristga ham yozadi', () => {
    expect(sendableDepartments('superadmin')).toContain('legal');
  });
  it('menejer, o‘qituvchi va moliyachi yuristni tanlay olmaydi', () => {
    for (const role of ['manager', 'teacher', 'accountant', 'head_manager']) {
      expect(sendableDepartments(role)).not.toContain('legal');
      expect(sendableDepartments(role)).toContain('hr');
    }
  });
});
