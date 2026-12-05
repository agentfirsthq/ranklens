import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';

export interface RequestState<T> {
  data?: T;
  error?: string;
  status?: number;
}

/**
 * Runs `load` whenever it or `refresh` changes and returns `undefined` until the
 * matching response arrives, so a late response never paints over a newer view.
 * `load` must be stable (module-level or useCallback); returning null skips the request.
 */
export function useRequest<T>(load: () => Promise<T> | null, refresh: number): RequestState<T> | undefined {
  const [result, setResult] = useState<{ load: typeof load; refresh: number } & RequestState<T>>();
  useEffect(() => {
    let active = true;
    load()?.then(
      (data) => active && setResult({ load, refresh, data }),
      (err: unknown) =>
        active &&
        setResult({
          load,
          refresh,
          error: err instanceof Error ? err.message : String(err),
          status: err instanceof ApiError ? err.status : undefined,
        }),
    );
    return () => {
      active = false;
    };
  }, [load, refresh]);
  return result?.load === load && result.refresh === refresh ? result : undefined;
}
