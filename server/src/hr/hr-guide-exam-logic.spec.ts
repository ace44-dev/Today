import { describe, expect, it } from 'vitest';
import { cleanGuidePlan, guideExamNoticeText, guideExamTitle, offlineGeoError } from './hr-guide-exam-logic.js';

describe('cleanGuidePlan', () => {
  const available = new Map([[1, 5], [2, 3]]);

  it('takror darslarni qo‘shadi va 0 larni tashlaydi', () => {
    const r = cleanGuidePlan([{ lessonId: 1, count: 2 }, { lessonId: 1, count: 1 }, { lessonId: 2, count: 0 }], available);
    expect(r.error).toBeNull();
    expect(r.plan).toEqual([{ lessonId: 1, count: 3 }]);
  });

  it('darsdagidan ko‘p savol so‘ralsa xato', () => {
    expect(cleanGuidePlan([{ lessonId: 2, count: 4 }], available).error).toBe('Mavzuda 3 ta savol bor, 4 ta söralgan.');
  });

  it('bo‘sh reja yoki noma’lum dars xato', () => {
    expect(cleanGuidePlan([], available).error).toMatch(/Kamida bitta mavzu/);
    expect(cleanGuidePlan([{ lessonId: 9, count: 1 }], available).error).toMatch(/topilmadi/);
  });
});

describe('guideExamTitle', () => {
  it('bitta va ko‘p mavzu', () => {
    expect(guideExamTitle(['Qabul'])).toBe('Yöriqnoma: Qabul');
    expect(guideExamTitle(['Qabul', 'Tölov', 'Guruh'])).toBe('Yöriqnoma: Qabul va yana 2 mavzu');
  });
});

describe('offlineGeoError', () => {
  it('filial ichida yoki nuqta kiritilmagan bo‘lsa ruxsat', () => {
    expect(offlineGeoError({ distanceM: 20, flag: null }, true)).toBeNull();
    expect(offlineGeoError({ distanceM: null, flag: 'no_geo' }, false)).toBeNull();
  });

  it('tashqarida, GPS kuchsiz yoki joylashuv yo‘q bo‘lsa xato', () => {
    expect(offlineGeoError({ distanceM: 900, flag: 'outside_geofence' }, true)).toMatch(/taşqarida/);
    expect(offlineGeoError({ distanceM: 400, flag: 'geo_weak' }, true)).toMatch(/aniq emas/);
    expect(offlineGeoError({ distanceM: null, flag: 'no_geo' }, true)).toMatch(/olinmadi/);
  });
});

describe('guideExamNoticeText', () => {
  it('nom, boshlash oralig‘i, vaqti, joy va o‘tish foizi; HTML qochiriladi', () => {
    const text = guideExamNoticeText('Yöriqnoma: <Qabul>', '30.12, 10:00–11:00', 30, 'Online', 70);
    expect(text).toContain('&lt;Qabul&gt;');
    expect(text).toContain('Boşlaş mumkin: <b>30.12, 10:00–11:00</b>');
    expect(text).toContain('30 daqiqa');
    expect(text).toContain('70 %');
  });
});
