import { BadRequestException } from '@nestjs/common';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** "YYYY-MM-DD" ni tekshiradi; berilmasa `fallback` qaytaradi. */
export function parseDate(value: string | undefined, fallback: string): string {
  if (value === undefined || value === '') return fallback;
  if (!ISO_DATE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new BadRequestException('Sana YYYY-MM-DD formatida bo‘lishi kerak.');
  }
  return value;
}

export function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Bugundan `days` kun oldingi sana. */
export function daysAgo(days: number): string {
  return isoDate(new Date(Date.now() - days * 86_400_000));
}
