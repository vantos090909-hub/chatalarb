import { useEffect, useState, useSyncExternalStore } from 'react';
import { DEFAULT_APP, iconUrl, type AppIdentity } from '../../shared/app';
import type { Look } from '../../shared/types';

const LOOK_KEY = 'chat-entry-look';
const APP_KEY = 'chat-app';

function remembered<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

let current: AppIdentity = { ...DEFAULT_APP, ...remembered<Partial<AppIdentity>>(APP_KEY) };
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The name and icon the owner chose. The last ones show at once while the current ones load. */
export const app = () => current;
export const useApp = () => useSyncExternalStore(subscribe, app);

export function setApp(next: AppIdentity) {
  if (JSON.stringify(next) === JSON.stringify(current)) return;
  current = next;
  localStorage.setItem(APP_KEY, JSON.stringify(next));
  showApp();
  // Reading the manifest again lets the browser offer the new name and icon without a reload.
  const manifest = document.querySelector('link[rel=manifest]');
  manifest?.replaceWith(manifest.cloneNode());
  listeners.forEach((listener) => listener());
}

const link = (selector: string) => document.querySelector<HTMLLinkElement>(selector);
const originals = new Map<HTMLLinkElement, string>();

/** Puts the name and icon into the page, for the browser's tab and for iPhones. */
export function showApp() {
  document.title = current.name;
  document.querySelector('meta[name=apple-mobile-web-app-title]')?.setAttribute('content', current.name);
  for (const [icon, size] of [
    [link('link[rel=icon][type]'), 'any192'],
    [link('link[rel=apple-touch-icon]'), 'maskable512'],
  ] as const) {
    if (!icon) continue;
    if (!originals.has(icon)) originals.set(icon, icon.href);
    icon.href = current.icons ? iconUrl(current.icons[size]) : originals.get(icon)!;
    if (size === 'any192') icon.type = current.icons ? 'image/png' : 'image/svg+xml';
  }
  // The page shown without a connection carries the name too.
  void navigator.serviceWorker?.ready.then(({ active }) => active?.postMessage({ name: current.name }));
}

export const rememberEntryLook = (look: Look) => localStorage.setItem(LOOK_KEY, JSON.stringify(look));

/** The background the owner chose for the entry screen. The last one shows at once while the current one loads. */
export function useEntryLook(): Look | null {
  const [look, setLook] = useState(() => remembered<Look>(LOOK_KEY));
  useEffect(() => {
    let mounted = true;
    fetch('/api/site')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((site: { look: Look; app: AppIdentity }) => {
        rememberEntryLook(site.look);
        setApp(site.app);
        if (mounted) setLook(site.look);
      })
      // Without it the entry screen keeps its usual background.
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);
  return look;
}
