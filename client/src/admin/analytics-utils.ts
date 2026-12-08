import { useEffect, useState } from "react";

export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export const compact = (value: number) => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace(/\.0$/, "")} mlrd`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")} mln`;
  if (abs >= 1_000) return `${Math.round(value / 1_000)} ming`;
  return String(Math.round(value));
};
export const share = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);
export const pctText = (value: number | null) => (value === null ? "—" : `${String(value).replace(".", ",")}%`);

/** Raqam 0 dan maqsadgacha silliq sanaladi (harakat kamaytirilgan bo'lsa — darhol). */
export function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  const still = reducedMotion();
  useEffect(() => {
    if (still) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setValue(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration, still]);
  return still ? target : value;
}

