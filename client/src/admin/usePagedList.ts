import { useCallback, useEffect, useRef, useState } from "react";
import type { Paged } from "../services/adminApi";

export const PAGE_SIZES = [10, 20, 50, 100] as const;

/** Qiymat o'zgarishini `delay` ms kechiktiradi (qidiruvda har harfga so'rov ketmasligi uchun). */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

type PagedResult<T, Extra> = Paged<T> & Extra;

/**
 * Serverdan sahifalab ro'yxat oladi. `deps` (qidiruv, filtrlar) o'zgarsa sahifa
 * 1 ga qaytadi; eskirgan javoblar e'tiborsiz qoldiriladi.
 */
export function usePagedList<T, Extra = unknown>(
  fetcher: (page: number, pageSize: number) => Promise<PagedResult<T, Extra>>,
  deps: readonly unknown[],
  initialPageSize = 20,
  enabled = true,
) {
  const key = JSON.stringify(deps);
  const [pageState, setPageState] = useState({ key, page: 1 });
  const [pageSize, setPageSizeState] = useState(initialPageSize);
  const [data, setData] = useState<PagedResult<T, Extra> | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  const requestRef = useRef(0);

  const page = pageState.key === key ? pageState.page : 1;

  useEffect(() => {
    if (!enabled) return;
    const id = requestRef.current + 1;
    requestRef.current = id;
    setLoading(true);
    fetcherRef
      .current(page, pageSize)
      .then((result) => {
        if (id !== requestRef.current) return;
        const lastPage = Math.max(1, Math.ceil(result.total / result.pageSize));
        if (page > lastPage) {
          setPageState({ key, page: lastPage });
          return;
        }
        setData(result);
        setError("");
        setLoading(false);
      })
      .catch((cause: unknown) => {
        if (id !== requestRef.current) return;
        setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi.");
        setLoading(false);
      });
  }, [key, page, pageSize, tick, enabled]);

  return {
    data,
    items: data?.items ?? [],
    total: data?.total ?? 0,
    page,
    pageSize,
    loading,
    error,
    setPage: (next: number) => setPageState({ key, page: Math.max(1, next) }),
    setPageSize: (next: number) => {
      setPageSizeState(next);
      setPageState({ key, page: 1 });
    },
    reload: useCallback(() => setTick((value) => value + 1), []),
  };
}
