import { useSyncExternalStore } from 'react';

/** The fonts for names, messages, menus and profiles. All of them join their letters. */
export const FONTS = {
  naskh: 'نسخ كلاسيكي',
  amiri: 'أميري',
  tajawal: 'تجوال',
  cairo: 'القاهرة',
};
export type FontId = keyof typeof FONTS;

export const SIZES = { compact: 'مضغوط', normal: 'عادي', large: 'كبير' };
export type SizeId = keyof typeof SIZES;

interface TextLook {
  font: FontId;
  size: SizeId;
}

const KEY = 'chat-text-look';
function stored(): TextLook {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return {
      font: Object.hasOwn(FONTS, saved.font) ? saved.font : 'naskh',
      size: Object.hasOwn(SIZES, saved.size) ? saved.size : 'compact',
    };
  } catch {
    return { font: 'naskh', size: 'compact' };
  }
}

let look = stored();
const listeners = new Set<() => void>();
export const textFont = () => look.font;

/** index.css reads these two attributes. */
export function applyTextLook() {
  document.documentElement.dataset.font = look.font;
  document.documentElement.dataset.size = look.size;
}

export function setTextLook(change: Partial<TextLook>) {
  look = { ...look, ...change };
  localStorage.setItem(KEY, JSON.stringify(look));
  applyTextLook();
  listeners.forEach((listener) => listener());
}

/** The font and size chosen on this device. */
export const useTextLook = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => look
  );
