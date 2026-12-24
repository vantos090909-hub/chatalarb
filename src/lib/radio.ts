import { useSyncExternalStore } from 'react';
import type { Station } from '../../shared/radio';
import { app } from './site';

const VOLUME_KEY = 'chat-radio-volume';

interface RadioState {
  station: Station | null;
  status: 'off' | 'loading' | 'playing' | 'failed';
  volume: number;
}

const stored = Number(localStorage.getItem(VOLUME_KEY) ?? NaN);
let state: RadioState = { station: null, status: 'off', volume: stored >= 0 && stored <= 1 ? stored : 0.7 };
const listeners = new Set<() => void>();
function set(patch: Partial<RadioState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

// One player outside React, so the station keeps playing while rooms and windows change.
const player = new Audio();
player.preload = 'none';
player.volume = state.volume;
player.addEventListener('playing', () => set({ status: 'playing' }));
player.addEventListener('waiting', () => state.status === 'playing' && set({ status: 'loading' }));
// The phone's own controls, or a call, may pause it.
player.addEventListener('pause', () => player.paused && state.status !== 'off' && stop());
// Emptying the source on stop also raises an error; only a failure of the chosen station counts.
player.addEventListener('error', () => state.status !== 'off' && set({ status: 'failed' }));

export function play(station: Station) {
  set({ station, status: 'loading' });
  player.src = station.url;
  player.play().catch((error: DOMException) => {
    // AbortError: another station or a stop came before this one began.
    if (error.name !== 'AbortError' && state.station?.url === station.url && state.status !== 'off') set({ status: 'failed' });
  });
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: station.name, artist: app().name });
}

/** Drops the connection too: a paused live stream would otherwise keep using the visitor's data. */
export function stop() {
  set({ status: 'off' });
  player.pause();
  player.removeAttribute('src');
  player.load();
}

export function setVolume(volume: number) {
  // iPhones ignore this and follow the side buttons.
  player.volume = volume;
  localStorage.setItem(VOLUME_KEY, String(volume));
  set({ volume });
}

/** Silences the radio while the microphone records. */
export const hush = (on: boolean) => {
  player.muted = on;
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useRadio = () => useSyncExternalStore(subscribe, () => state);
