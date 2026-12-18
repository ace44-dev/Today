import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Ma'lumot jadvallari: har INSERT filialni aniq berishi shart (bazadagi DEFAULT faqat vaqtinchalik xavfsizlik to'ri). */
const FILIAL_TABLES = [
  'student_intakes', 'school_students', 'groups', 'school_groups', 'rooms', 'payments',
  'expenses', 'exam_events', 'exam_tablets', 'legal_cases', 'purchases',
];

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'migrations' ? [] : sources(path);
    return path.endsWith('.ts') && !path.endsWith('.spec.ts') ? [path] : [];
  });
}

describe('filial INSERT guard', () => {
  it('every server INSERT into a filial-owned table lists filial_id', () => {
    const missing: string[] = [];
    for (const file of sources(join(__dirname, '..'))) {
      const text = readFileSync(file, 'utf8');
      for (const table of FILIAL_TABLES) {
        const pattern = new RegExp(`INSERT INTO "?${table}"?\\s*\\(([^)]*)\\)`, 'g');
        for (const match of text.matchAll(pattern)) {
          if (!/\bfilial_id\b/.test(match[1])) missing.push(`${file.split(/[\\/]src[\\/]/)[1]}: ${table}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('the guard itself notices a missing column', () => {
    const sample = 'INSERT INTO rooms (name, capacity) VALUES ($1, $2)';
    const match = /INSERT INTO "?rooms"?\s*\(([^)]*)\)/.exec(sample);
    expect(/\bfilial_id\b/.test(match![1])).toBe(false);
  });

  it('rolga qarab bildirishnoma yuboradigan har INSERT filialni cheklaydi (boshqa filial xodimiga xabar bormasin)', () => {
    const leaks: string[] = [];
    for (const file of sources(join(__dirname, '..'))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/INSERT INTO user_notifications[^`]*/g)) {
        // Rol bo'yicha tanlansa (`role = 'manager'`), filial sharti bo'lishi shart; aniq foydalanuvchiga (user_id) yuborilsa shart emas.
        if (/\brole\b\s*(=|IN|=\s*ANY)/.test(match[0]) && !/filial_id/.test(match[0])) leaks.push(file.split(/[\\/]src[\\/]/)[1]);
      }
    }
    expect(leaks).toEqual([]);
  });
});
