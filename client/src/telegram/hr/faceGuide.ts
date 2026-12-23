import { useEffect, useRef, useState, type RefObject } from 'react';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

/** Jonli yuz kuzatuvi holati: ko'rsatma matni shu holatdan olinadi. */
export type GuideState = 'loading' | 'unavailable' | 'noface' | 'many' | 'far' | 'center' | 'blink' | 'captured';

export const GUIDE_TEXT: Record<GuideState, string> = {
  loading: 'Kamera tayyorlanmoqda…',
  unavailable: 'Yuzni kuzatib bölmadi: tugmani bosib suratga oling.',
  noface: 'Yuzingizni ramkaga oling',
  many: 'Kadrda faqat siz bo‘ling',
  far: 'Telefonni yaqinroq tuting',
  center: 'Yuzingizni markazga oling',
  blink: 'Endi bir marta ko‘zingizni yumib oçing',
  captured: 'Tayyor',
};

let shared: Promise<FaceLandmarker | null> | null = null;

/** Model bir marta yuklanadi (taxminan 4 MB) va keyingi ochilishlarda qayta ishlatiladi. */
function loadLandmarker(): Promise<FaceLandmarker | null> {
  shared ??= (async () => {
    try {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM);
      return await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO', numFaces: 2, outputFaceBlendshapes: true,
      });
    } catch {
      shared = null;
      return null;
    }
  })();
  return shared;
}

/** Ilova ochilganda modelni oldindan yuklab qo'yish uchun. */
export const preloadFaceGuide = () => { void loadLandmarker(); };

/**
 * Kamera oqimida yuzni real vaqtda kuzatadi: bitta yuz, yetarli kattalikda, markazda bo'lsa,
 * ko'z yumib-ochilishini kutadi (tiriklik tekshiruvi) va shunda `onCapture` ni chaqiradi.
 */
export function useFaceGuide(video: RefObject<HTMLVideoElement | null>, active: boolean, onCapture: () => void): GuideState {
  const [state, setState] = useState<GuideState>('loading');
  const capture = useRef(onCapture);
  useEffect(() => { capture.current = onCapture; }, [onCapture]);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    let frame = 0;
    let phase: 'open' | 'closed' = 'open';
    let sawOpen = false;
    let last = -1;
    setState('loading');
    void loadLandmarker().then((landmarker) => {
      if (!alive) return;
      if (!landmarker) { setState('unavailable'); return; }
      const tick = () => {
        if (!alive) return;
        const el = video.current;
        if (el && el.readyState >= 2 && el.videoWidth && el.currentTime !== last) {
          last = el.currentTime;
          const result = landmarker.detectForVideo(el, performance.now());
          const faces = result.faceLandmarks ?? [];
          let next: GuideState;
          if (!faces.length) next = 'noface';
          else if (faces.length > 1) next = 'many';
          else {
            const xs = faces[0].map((p) => p.x), ys = faces[0].map((p) => p.y);
            const w = Math.max(...xs) - Math.min(...xs);
            const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
            if (w < 0.3) next = 'far';
            else if (Math.abs(cx - 0.5) > 0.18 || Math.abs(cy - 0.5) > 0.22) next = 'center';
            else next = 'blink';
          }
          if (next === 'blink') {
            const shapes = result.faceBlendshapes?.[0]?.categories ?? [];
            const score = (name: string) => shapes.find((c) => c.categoryName === name)?.score ?? 0;
            const closed = score('eyeBlinkLeft') > 0.5 && score('eyeBlinkRight') > 0.5;
            const open = score('eyeBlinkLeft') < 0.25 && score('eyeBlinkRight') < 0.25;
            if (phase === 'open' && open) sawOpen = true;
            if (phase === 'open' && closed && sawOpen) phase = 'closed';
            else if (phase === 'closed' && open) {
              // Ko'z yumildi va qayta ochildi: tirik odam. Ochiq ko'z bilan surat olinadi.
              setState('captured');
              capture.current();
              return;
            }
          } else {
            phase = 'open';
          }
          setState(next);
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    return () => { alive = false; cancelAnimationFrame(frame); };
  }, [active, video]);

  return state;
}
