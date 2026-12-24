import { useEffect, useState } from "react";
import { compact } from "./analytics-utils";

export const som = (value: number) => `${value < 0 ? "−" : ""}${compact(Math.abs(value))} söm`;

export function useLoaded<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ data: T | null; error: string; key: string }>({ data: null, error: "", key: "" });
  useEffect(() => {
    let alive = true;
    load().then((data) => { if (alive) setState({ data, error: "", key }); }).catch((cause) => { if (alive) setState({ data: null, error: cause instanceof Error ? cause.message : "Yuklab bölmadi.", key }); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { data: state.key === key ? state.data : null, error: state.key === key ? state.error : "" };
}
