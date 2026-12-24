import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText, get } from './api';

/** Loads `path` now, whenever `version` changes, and every `everyMs` while the page is visible. */
export function useData<T>(path: string, version: unknown = null, everyMs?: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Answers may arrive out of order. Only the one to the last question is shown.
  const asked = useRef(0);

  const load = useCallback(async () => {
    const ask = ++asked.current;
    try {
      const answer = await get<T>(path);
      if (ask !== asked.current) return;
      setData(answer);
      setError(null);
    } catch (cause) {
      if (ask === asked.current) setError(errorText(cause));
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
