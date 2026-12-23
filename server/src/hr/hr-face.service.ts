import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';
import { FaceEngineService, type FaceAnalysis } from './face/face-engine.service.js';
import { bestScore, faceVerdict } from './face/face-math.js';
import { readSelfie, removeSelfie, saveSelfie } from './hr-selfie.storage.js';

export type FaceCheck =
  | { status: 'match' | 'unsure' | 'mismatch'; score: number }
  | { status: 'no_ref' };

const REASON: Record<Exclude<FaceAnalysis, { ok: true }>['reason'], string> = {
  no_face: 'Rasmda yuz topilmadi: kamerani yuzingizga to‘g‘rilab, yorug‘ joyda qayta urining.',
  many_faces: 'Kadrda faqat bitta odam bo‘lishi kerak.',
  small_face: 'Yuz juda kichik: telefonni yaqinroq tuting.',
  bad_image: 'Rasm o‘qilmadi: JPEG rasm yuboring.',
  unavailable: 'Yuz tekshiruvi vaqtincha ishlamayapti. HR bölimiga xabar bering.',
};

/**
 * Davomat selfisini xodimning namuna yuzi bilan o'z serverimizda solishtiradi (YuNet + SFace).
 * Rasm tashqi xizmatga yuborilmaydi. Namuna rasmini faqat HR yuklaydi.
 */
@Injectable()
export class HrFaceService {
  private readonly logger = new Logger(HrFaceService.name);

  constructor(private readonly dataSource: DataSource, private readonly engine: FaceEngineService) {}

  /** Rasm tahlili; yuz topilmasa tushunarli xato. */
  async embed(buffer: Buffer): Promise<number[]> {
    const result = await this.engine.analyze(buffer);
    if (!result.ok) throw new BadRequestException(REASON[result.reason]);
    return result.embedding;
  }

  /** Xodimning yuz izlari: faqat HR yuklagan namunadan (xodimning o'zi yuklagan eski rasm hisoblanmaydi). */
  private async references(employeeId: number): Promise<number[][] | null> {
    const [row] = await this.dataSource.query(`SELECT face_embeddings AS emb FROM employees WHERE id = $1`, [employeeId]);
    return Array.isArray(row?.emb) && row.emb.length ? (row.emb as number[][]) : null;
  }

  /** Davomat selfisini tekshiradi. Yuz topilmasa yoki boshqa odam bo'lsa xato qaytaradi. */
  async check(employeeId: number, photo: string): Promise<FaceCheck> {
    const refs = await this.references(employeeId);
    if (!refs) return { status: 'no_ref' };
    const buffer = await readSelfie(photo);
    if (!buffer) throw new BadRequestException('Selfi olinmadi.');
    const probe = await this.embed(buffer);
    const score = bestScore(probe, refs);
    return { status: faceVerdict(score), score: Math.round(score * 1000) / 1000 };
  }

  /** HR xodimning namuna rasmlarini (1–3 ta) yuklaydi: har birida bitta aniq yuz bo'lishi shart. */
  async uploadReferences(employeeId: number, buffers: Buffer[], scope: FilialScope): Promise<{ ok: true; photos: number }> {
    if (!buffers.length) throw new BadRequestException('Kamida bitta rasm yuklang.');
    const [emp] = await this.dataSource.query(
      `SELECT id FROM employees e WHERE e.id = $1 AND ${scope.all ? '(e.filial_id = ANY($2::int[]) OR e.filial_id IS NULL)' : 'e.filial_id = ANY($2::int[])'}`,
      [employeeId, scope.ids]);
    if (!emp) throw new NotFoundException('Xodim topilmadi');
    return this.store(employeeId, buffers, 'hr');
  }

  /**
   * Xodim o'zi Mini App'da ro'yxatdan o'tadi: faqat namuna hali yo'q bo'lsa (HR yuklaganini almashtira olmaydi).
   * Telefon jonli tekshiruvdan (ko'z yumib-ochish) keyin bir nechta kadr yuboradi.
   */
  async registerSelf(employeeId: number, buffers: Buffer[]): Promise<{ ok: true; photos: number }> {
    if (!buffers.length) throw new BadRequestException('Rasm olinmadi.');
    const [emp] = await this.dataSource.query(`SELECT face_embeddings IS NOT NULL AS has FROM employees WHERE id = $1 AND status <> 'dismissed'`, [employeeId]);
    if (!emp) throw new NotFoundException('Xodim topilmadi');
    if (emp.has) throw new ConflictException('Yuzingiz allaqachon ro‘yxatdan ötgan. Almaştiriş uçun HR bölimiga murojaat qiling.');
    return this.store(employeeId, buffers, 'self');
  }

  /** Har rasmda bitta aniq yuz va hammasi bir odamniki bo'lishi shart; birinchisi namuna rasm bo'ladi. */
  private async store(employeeId: number, buffers: Buffer[], source: 'hr' | 'self'): Promise<{ ok: true; photos: number }> {
    const embeddings: number[][] = [];
    for (const [index, buffer] of buffers.entries()) {
      const result = await this.engine.analyze(buffer);
      if (!result.ok) throw new BadRequestException(buffers.length > 1 ? `${index + 1}-rasm: ${REASON[result.reason]}` : REASON[result.reason]);
      embeddings.push(result.embedding);
    }
    for (let i = 1; i < embeddings.length; i++) {
      if (faceVerdict(bestScore(embeddings[i], [embeddings[0]])) === 'mismatch') throw new BadRequestException(`${i + 1}-rasmdagi odam 1-rasmdagidan boshqa.`);
    }
    const photo = await saveSelfie(buffers[0]);
    if (!photo) throw new BadRequestException('Rasm saqlanmadi.');
    try {
      await this.dataSource.query(
        `UPDATE employees SET photo_ref = $2, face_embeddings = $3::jsonb, face_source = $4, updated_at = now() WHERE id = $1`,
        [employeeId, photo, JSON.stringify(embeddings), source]);
    } catch (error) {
      await removeSelfie(photo);
      throw error;
    }
    this.logger.log(`Xodim ${employeeId}: ${embeddings.length} ta yuz namunasi (${source === 'hr' ? 'HR' : 'o‘zi'})`);
    return { ok: true, photos: embeddings.length };
  }
}
