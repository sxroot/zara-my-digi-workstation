import { useEffect, useState } from 'react';
import { demo, useDemoVersion } from '../lib/demo';
import type { ApiResult } from './types';

interface QueryState<T> {
  data?: T;
  loading: boolean;
  error?: string;
  stale: boolean;
  offline: boolean;
}

/**
 * Loads data through a service adapter. The hook never embeds fixture state:
 * components call services, and a live adapter can replace the service.
 * Global demo toggles (offline/stale/error) are represented here.
 */
export function useDemoQuery<T>(loader: () => Promise<ApiResult<T>>, deps: unknown[] = []): {
  data?: T;
  loading: boolean;
  error?: string;
  stale: boolean;
  offline: boolean;
  refresh: () => void;
} {
  const version = useDemoVersion();
  const [state, setState] = useState<QueryState<T>>({ loading: true, stale: false, offline: false });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setState((current) => ({ ...current, loading: true, error: undefined }));

    loader()
      .then((result) => {
        if (!alive) return;
        setState({
          data: result.data,
          loading: false,
          stale: result.meta.stale || demo.prefs.stale,
          offline: demo.prefs.offline,
        });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        console.warn('[zmd-query-fail]', error instanceof Error ? (error.stack ?? error.message) : error);
        setState({
          data: undefined,
          loading: false,
          error: error instanceof Error ? error.message : 'Something went wrong.',
          stale: false,
          offline: false,
        });
      });

    return () => {
      alive = false;
    };
    // loader is intentionally stable per screen; deps + global version control refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version, reloadKey]);

  return {
    ...state,
    refresh: () => setReloadKey((key) => key + 1),
  };
}

export function useLocalStorageState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* ignore */
    }
  }, [key, value]);

  return [value, setValue] as const;
}
