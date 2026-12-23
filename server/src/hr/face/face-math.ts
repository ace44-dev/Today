/**
 * Yuz tanish uchun sof hisob-kitob (model va fayl tizimisiz, testlanadigan qism).
 * Detektor: OpenCV YuNet (2023mar), kirish 640x640 BGR. Yuz izi: OpenCV SFace (2021dec), kirish 112x112 RGB.
 */

export const DET_SIZE = 640;
export const REC_SIZE = 112;
const STRIDES = [8, 16, 32] as const;

/** ArcFace/SFace standart 5 nuqtali andozasi (112x112): o'ng ko'z, chap ko'z, burun, og'izning o'ng va chap burchagi. */
export const ALIGN_TEMPLATE: ReadonlyArray<readonly [number, number]> = [
  [38.2946, 51.6963], [73.5318, 51.5014], [56.0252, 71.7366], [41.5493, 92.3655], [70.7299, 92.2041],
];

/** Solishtirish chegaralari (kosinus o'xshashlik). OpenCV SFace uchun tavsiya: 0.363. */
export const FACE_MATCH = 0.363;
/** Bundan past: aniq boshqa odam, kirish rad etiladi. Oraliq: "aniq emas", HR ko'radi. */
export const FACE_REJECT = 0.28;

export interface RgbaImage { width: number; height: number; data: Uint8Array | Uint8ClampedArray }
export interface DetectedFace { score: number; box: [number, number, number, number]; landmarks: Array<[number, number]> }
export type FaceVerdict = 'match' | 'unsure' | 'mismatch';

export function faceVerdict(score: number): FaceVerdict {
  if (score >= FACE_MATCH) return 'match';
  if (score < FACE_REJECT) return 'mismatch';
  return 'unsure';
}

/** Rasmni 640x640 ga sig'diradi (nisbat saqlanadi, qolgani qora) va YuNet uchun BGR NCHW tensor qiladi. */
export function detectorInput(img: RgbaImage): { tensor: Float32Array; scale: number } {
  const scale = DET_SIZE / Math.max(img.width, img.height);
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const plane = DET_SIZE * DET_SIZE;
  const out = new Float32Array(3 * plane);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(img.height - 1, Math.max(0, (y + 0.5) / scale - 0.5));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(img.width - 1, Math.max(0, (x + 0.5) / scale - 0.5));
      const [r, g, b] = sample(img, sx, sy);
      const i = y * DET_SIZE + x;
      out[i] = b; out[plane + i] = g; out[2 * plane + i] = r;
    }
  }
  return { tensor: out, scale };
}

/** YuNet chiqishlaridan yuzlarni yig'adi (asl rasm koordinatalarida), NMS bilan. */
export function decodeDetections(outputs: Record<string, Float32Array>, scale: number, minScore = 0.6): DetectedFace[] {
  const faces: DetectedFace[] = [];
  for (const s of STRIDES) {
    const cls = outputs[`cls_${s}`], obj = outputs[`obj_${s}`], bbox = outputs[`bbox_${s}`], kps = outputs[`kps_${s}`];
    if (!cls || !obj || !bbox || !kps) continue;
    const cols = DET_SIZE / s;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(clamp01(cls[i]) * clamp01(obj[i]));
      if (score < minScore) continue;
      const r = Math.floor(i / cols), c = i % cols;
      const cx = (c + bbox[i * 4]) * s, cy = (r + bbox[i * 4 + 1]) * s;
      const w = Math.exp(bbox[i * 4 + 2]) * s, h = Math.exp(bbox[i * 4 + 3]) * s;
      const landmarks: Array<[number, number]> = [];
      for (let k = 0; k < 5; k++) landmarks.push([((kps[i * 10 + 2 * k] + c) * s) / scale, ((kps[i * 10 + 2 * k + 1] + r) * s) / scale]);
      faces.push({ score, box: [(cx - w / 2) / scale, (cy - h / 2) / scale, w / scale, h / scale], landmarks });
    }
  }
  return nms(faces, 0.3);
}

/** 5 nuqtadan andozaga o'xshashlik o'zgartirishi (aylantirish+masshtab+siljish) va 112x112 RGB NCHW tensor. */
export function alignedInput(img: RgbaImage, landmarks: Array<[number, number]>): Float32Array {
  // Kompleks sonlar bilan eng kichik kvadratlar: q = a·p + t (a — masshtab va burilish).
  const n = landmarks.length;
  let px = 0, py = 0, qx = 0, qy = 0;
  for (let i = 0; i < n; i++) { px += landmarks[i][0]; py += landmarks[i][1]; qx += ALIGN_TEMPLATE[i][0]; qy += ALIGN_TEMPLATE[i][1]; }
  px /= n; py /= n; qx /= n; qy /= n;
  let num_re = 0, num_im = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const ax = landmarks[i][0] - px, ay = landmarks[i][1] - py;
    const bx = ALIGN_TEMPLATE[i][0] - qx, by = ALIGN_TEMPLATE[i][1] - qy;
    num_re += bx * ax + by * ay; num_im += by * ax - bx * ay; den += ax * ax + ay * ay;
  }
  const are = num_re / (den || 1), aim = num_im / (den || 1);
  const mag = are * are + aim * aim || 1;
  const plane = REC_SIZE * REC_SIZE;
  const out = new Float32Array(3 * plane);
  for (let y = 0; y < REC_SIZE; y++) {
    for (let x = 0; x < REC_SIZE; x++) {
      // p = (q - t) / a, t = q̄ - a·p̄  =>  p = (q - q̄)/a + p̄
      const dx = x - qx, dy = y - qy;
      const sx = (dx * are + dy * aim) / mag + px;
      const sy = (dy * are - dx * aim) / mag + py;
      const [r, g, b] = sample(img, sx, sy);
      const i = y * REC_SIZE + x;
      out[i] = r; out[plane + i] = g; out[2 * plane + i] = b;
    }
  }
  return out;
}

export function normalize(vector: ArrayLike<number>): number[] {
  let sum = 0;
  for (let i = 0; i < vector.length; i++) sum += vector[i] * vector[i];
  const norm = Math.sqrt(sum) || 1;
  return Array.from(vector, (v) => v / norm);
}

/** Normallangan vektorlar uchun kosinus o'xshashlik. */
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let dot = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) dot += a[i] * b[i];
  return dot;
}

/** Bir nechta namunadan eng yuqori o'xshashlik. */
export function bestScore(probe: ArrayLike<number>, references: ReadonlyArray<ArrayLike<number>>): number {
  return references.reduce((best, ref) => Math.max(best, cosine(probe, ref)), -1);
}

function clamp01(v: number) { return v < 0 ? 0 : v > 1 ? 1 : v; }

/** Bilinear olish; tashqarisi qora. */
function sample(img: RgbaImage, x: number, y: number): [number, number, number] {
  if (x < -1 || y < -1 || x > img.width || y > img.height) return [0, 0, 0];
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const px = (xx: number, yy: number, ch: number) => {
    if (xx < 0 || yy < 0 || xx >= img.width || yy >= img.height) return 0;
    return img.data[(yy * img.width + xx) * 4 + ch];
  };
  const out: [number, number, number] = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const top = px(x0, y0, ch) * (1 - fx) + px(x0 + 1, y0, ch) * fx;
    const bottom = px(x0, y0 + 1, ch) * (1 - fx) + px(x0 + 1, y0 + 1, ch) * fx;
    out[ch] = top * (1 - fy) + bottom * fy;
  }
  return out;
}

function iou(a: DetectedFace['box'], b: DetectedFace['box']) {
  const x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
  const x2 = Math.min(a[0] + a[2], b[0] + b[2]), y2 = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return inter / (a[2] * a[3] + b[2] * b[3] - inter || 1);
}

function nms(faces: DetectedFace[], threshold: number): DetectedFace[] {
  const sorted = [...faces].sort((a, b) => b.score - a.score);
  const kept: DetectedFace[] = [];
  for (const face of sorted) if (kept.every((k) => iou(k.box, face.box) < threshold)) kept.push(face);
  return kept;
}
