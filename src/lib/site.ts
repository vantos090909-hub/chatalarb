import { useEffect, useState } from 'react';
import type { Look } from '../../shared/types';

const KEY = 'chat-entry-look';

function remembered(): Look | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

export const rememberEntryLook = (look: Look) => localStorage.setItem(KEY, JSON.stringify(look));

/** The background the owner chose for the entry screen. The last one shows at once while the current one loads. */
export function useEntryLook(): Look | null {
  const [look, setLook] = useState(remembered);
  useEffect(() => {
    let current = true;
    fetch('/api/site')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((site: { look: Look }) => {
        rememberEntryLook(site.look);
        if (current) setLook(site.look);
      })
      // Without it the entry screen keeps its usual background.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  return look;
}
