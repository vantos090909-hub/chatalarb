import { useCallback, useEffect, useState } from 'react';
import { errorText, get } from './api';

/** Loads `path` now, whenever `version` changes, and every `everyMs` while the page is visible. */
export function useData<T>(path: string, version: unknown = null, everyMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await get<T>(path));
      setError(null);
    } catch (cause) {
      setError(errorText(cause));
    }
  }, [path]);

  useEffect(() => void load(), [load, version]);
  useEffect(() => {
    if (!everyMs) return;
    const timer = setInterval(() => !document.hidden && void load(), everyMs);
    return () => clearInterval(timer);
  }, [load, everyMs]);

  return { data, error, load };
}
