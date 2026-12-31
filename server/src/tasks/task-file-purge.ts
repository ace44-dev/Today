import type { DataSource } from 'typeorm';
import type { UploadsService } from '../uploads/uploads.service.js';

/**
 * Vazifa yoki shablondan olib tashlangan faylni diskdan o'chiradi, lekin uni hali biror vazifa rasmi, bosqich fayli
 * yoki shablon ishlatsa tegmaydi (shablondan berilgan vazifalar shablon bilan bir xil fayllarga ishora qiladi).
 */
export async function purgeUnusedTaskFiles(dataSource: DataSource, uploads: UploadsService, urls: string[]) {
  for (const url of new Set(urls)) {
    const [used] = await dataSource.query(
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM tasks WHERE images @> $1::jsonb)
          OR EXISTS (SELECT 1 FROM task_steps WHERE attachments @> $2::jsonb)
          OR EXISTS (SELECT 1 FROM task_templates WHERE images @> $1::jsonb OR steps @> $3::jsonb)`,
      [JSON.stringify([url]), JSON.stringify([{ url }]), JSON.stringify([{ files: [{ url }] }])],
    );
    if (!used) await uploads.remove(url);
  }
}
