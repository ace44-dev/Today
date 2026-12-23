import { describe, expect, it } from 'vitest';
import { ALIGN_TEMPLATE, DET_SIZE, FACE_MATCH, FACE_REJECT, REC_SIZE, alignedInput, bestScore, cosine, decodeDetections, detectorInput, faceVerdict, normalize } from './face-math.js';

describe('face-math', () => {
  it('chegaralar bo‘yicha qaror', () => {
    expect(faceVerdict(0.9)).toBe('match');
    expect(faceVerdict(FACE_MATCH)).toBe('match');
    expect(faceVerdict((FACE_MATCH + FACE_REJECT) / 2)).toBe('unsure');
    expect(faceVerdict(0.1)).toBe('mismatch');
  });

  it('normallash va kosinus', () => {
    const a = normalize([3, 4]);
    expect(a[0]).toBeCloseTo(0.6);
    expect(cosine(a, a)).toBeCloseTo(1);
    expect(bestScore(a, [normalize([-3, -4]), normalize([4, 3])])).toBeCloseTo(0.96);
  });

  it('andozadagi nuqtalar uchun hizalash rasmni o‘zgartirmaydi', () => {
    const w = REC_SIZE, h = REC_SIZE, data = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) { data[i * 4] = i % 256; data[i * 4 + 1] = 7; data[i * 4 + 2] = 9; }
    const out = alignedInput({ width: w, height: h, data }, ALIGN_TEMPLATE.map(([x, y]) => [x, y] as [number, number]));
    expect(out[5 * REC_SIZE + 5]).toBeCloseTo((5 * REC_SIZE + 5) % 256, 3);
    expect(out[REC_SIZE * REC_SIZE + 10]).toBeCloseTo(7, 3);
  });

  it('detektor kirishi BGR va o‘lchami 640', () => {
    const data = new Uint8Array([10, 20, 30, 255]);
    const { tensor, scale } = detectorInput({ width: 1, height: 1, data });
    expect(scale).toBe(DET_SIZE);
    expect(tensor[0]).toBe(30);
    expect(tensor[DET_SIZE * DET_SIZE]).toBe(20);
  });

  it('YuNet chiqishini yuzga aylantiradi va takrorni olib tashlaydi', () => {
    const n = (DET_SIZE / 32) ** 2;
    const out: Record<string, Float32Array> = {
      cls_32: new Float32Array(n), obj_32: new Float32Array(n), bbox_32: new Float32Array(n * 4), kps_32: new Float32Array(n * 10),
    };
    for (const i of [21, 22]) { out.cls_32[i] = 0.9; out.obj_32[i] = 0.9; out.bbox_32[i * 4 + 2] = 1; out.bbox_32[i * 4 + 3] = 1; }
    out.cls_32[22] = 0.8;
    const faces = decodeDetections(out, 1);
    expect(faces).toHaveLength(1);
    expect(faces[0].score).toBeCloseTo(0.9);
    expect(faces[0].box[2]).toBeCloseTo(Math.E * 32);
  });
});
