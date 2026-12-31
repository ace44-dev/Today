import { describe, expect, it } from 'vitest';
import { cleanTemplateSteps } from './task-templates.service.js';

describe('task templates', () => {
  it('drops empty steps and cleans files', () => {
    expect(cleanTemplateSteps([
      { title: '  Videoni köring ', files: [{ url: '/uploads/a-0123456789abcdef.mp4', name: '' }, { url: '/uploads/a-0123456789abcdef.mp4', name: 'x' }] },
      { title: '   ' },
      { title: 'Hisobot' },
    ])).toEqual([
      { title: 'Videoni köring', files: [{ url: '/uploads/a-0123456789abcdef.mp4', name: 'Video' }] },
      { title: 'Hisobot', files: [] },
    ]);
  });
});
