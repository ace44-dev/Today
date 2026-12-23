import { Injectable, Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as jpeg from 'jpeg-js';
import * as ort from 'onnxruntime-node';
import { DET_SIZE, REC_SIZE, alignedInput, decodeDetections, detectorInput, normalize, type RgbaImage } from './face-math.js';

/** Modellar papkasi: `HR_FACE_MODELS_DIR` yoki `server/models/face` (yunet.onnx, sface.onnx). */
const MODELS_DIR = process.env.HR_FACE_MODELS_DIR || join(process.cwd(), 'models', 'face');
/** Kichik yuz (rasm qisqa tomonining shu ulushidan kichik) aniq solishtirilmaydi. */
const MIN_FACE_RATIO = 0.12;

export type FaceAnalysis =
  | { ok: true; embedding: number[]; score: number }
  | { ok: false; reason: 'no_face' | 'many_faces' | 'small_face' | 'bad_image' | 'unavailable' };

/** O'z serverimizdagi yuz tanish: YuNet bilan yuzni topadi, SFace bilan 128 o'lchamli yuz izini chiqaradi. */
@Injectable()
export class FaceEngineService {
  private readonly logger = new Logger(FaceEngineService.name);
  private sessions: Promise<{ det: ort.InferenceSession; rec: ort.InferenceSession } | null> | null = null;

  available() {
    return existsSync(join(MODELS_DIR, 'yunet.onnx')) && existsSync(join(MODELS_DIR, 'sface.onnx'));
  }

  private load() {
    this.sessions ??= (async () => {
      if (!this.available()) {
        this.logger.error(`Yuz modellari topilmadi: ${MODELS_DIR} (yunet.onnx, sface.onnx)`);
        return null;
      }
      const options: ort.InferenceSession.SessionOptions = { logSeverityLevel: 3 };
      const [det, rec] = await Promise.all([
        ort.InferenceSession.create(join(MODELS_DIR, 'yunet.onnx'), options),
        ort.InferenceSession.create(join(MODELS_DIR, 'sface.onnx'), options),
      ]);
      return { det, rec };
    })().catch((error: unknown) => {
      this.logger.error(`Yuz modellari yuklanmadi: ${error instanceof Error ? error.message : String(error)}`);
      this.sessions = null;
      return null;
    });
    return this.sessions;
  }

  /** JPEG rasmda bitta yuzni topib, uning izini qaytaradi. */
  async analyze(jpegBuffer: Buffer): Promise<FaceAnalysis> {
    const models = await this.load();
    if (!models) return { ok: false, reason: 'unavailable' };
    let img: RgbaImage;
    try {
      img = jpeg.decode(jpegBuffer, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 256 });
    } catch {
      return { ok: false, reason: 'bad_image' };
    }
    const { tensor, scale } = detectorInput(img);
    const detOut = await models.det.run({ [models.det.inputNames[0]]: new ort.Tensor('float32', tensor, [1, 3, DET_SIZE, DET_SIZE]) });
    const raw: Record<string, Float32Array> = {};
    for (const [name, value] of Object.entries(detOut)) raw[name] = value.data as Float32Array;
    const faces = decodeDetections(raw, scale);
    if (!faces.length) return { ok: false, reason: 'no_face' };
    const byArea = [...faces].sort((a, b) => b.box[2] * b.box[3] - a.box[2] * a.box[3]);
    const main = byArea[0];
    // Ikkinchi yuz ham katta bo'lsa (asosiyning yarmidan katta), kadrda boshqa odam bor.
    if (byArea[1] && byArea[1].box[2] * byArea[1].box[3] > main.box[2] * main.box[3] * 0.5) return { ok: false, reason: 'many_faces' };
    if (Math.min(main.box[2], main.box[3]) < Math.min(img.width, img.height) * MIN_FACE_RATIO) return { ok: false, reason: 'small_face' };
    const recOut = await models.rec.run({
      [models.rec.inputNames[0]]: new ort.Tensor('float32', alignedInput(img, main.landmarks), [1, 3, REC_SIZE, REC_SIZE]),
    });
    const feature = Object.values(recOut)[0].data as Float32Array;
    return { ok: true, embedding: normalize(feature), score: main.score };
  }
}
