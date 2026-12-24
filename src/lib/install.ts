import { useSyncExternalStore } from 'react';

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const standalone = matchMedia('(display-mode: standalone)');
let offered: InstallPrompt | null = null;
let installed = standalone.matches || (navigator as { standalone?: boolean }).standalone === true;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

// Browsers offer installation once, early. The offer is kept for when the visitor presses the button.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  offered = event as InstallPrompt;
  changed();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  offered = null;
  changed();
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** True when the chat already runs, or was just installed, as an app. */
export const useInstalled = () => useSyncExternalStore(subscribe, () => installed);

/** Opens the browser's own install window. Returns false if this browser does not offer one. */
export async function install(): Promise<boolean> {
  if (!offered) return false;
  const prompt = offered;
  offered = null;
  await prompt.prompt();
  return true;
}

/** Lets the chat open, with a clear message, when there is no connection. */
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((registration) => {
        // An installed chat may stay open for days, so it looks for a newer version whenever it comes back to the screen.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') registration.update().catch(() => {});
        });
      })
      .catch((error) => console.error('Service worker registration failed', error));
  });
}
