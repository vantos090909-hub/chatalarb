import { useSyncExternalStore } from 'react';
import { OWNER_NAME } from '../../shared/rules';
import { textFont, type FontId } from './textLook';

/** Letters that connect to the letter after them. */
const CONNECTS = /[\u0626\u0628\u062A-\u062E\u0633-\u0647\u0649\u064A\u0678-\u0687\u069A-\u06BF\u06C1\u06C2\u06CC\u06CE\u06D0\u06D1]/;
const LETTER = /[\u0620-\u064A\u066E-\u06D3]/;
const MARK = /\p{M}/u;
// Small waw and small yeh stand on the line and cut a word in two. Each has a twin that sits above it.
const ABOVE: Record<string, string> = { '\u06E5': '\u08F3', '\u06E6': '\u06E7' };

/**
 * Ornate text as it should be drawn: every letter joined to the next, with the ornaments kept above them.
 * Decorated names are often typed in fixed letter shapes that no font can connect. Only for display: names are
 * saved, compared and edited as written.
 */
export function joined(text: string): string {
  if (!/[\u06E5\u06E6\uFB50-\uFBFF\uFE70-\uFEFC]/.test(text)) return text;
  // A mark in its fixed shape turns into a space or a stretch with the mark on it; only the mark is wanted.
  const chars = [
    ...text.replace(/[\uFB50-\uFBFF\uFE80-\uFEFC]/g, (char) => char.normalize('NFKC')).replace(/[\uFE70-\uFE7F]/g, (char) => char.normalize('NFKC').replace(/[ \u0640]/g, '')),
  ];
  let base = '';
  return chars
    .map((char, index) => {
      if (!ABOVE[char]) {
        if (!MARK.test(char)) base = char;
        return char;
      }
      const next = chars.slice(index + 1).find((other) => !ABOVE[other] && !MARK.test(other)) ?? '';
      // A short stretch of the line carries the ornament from one letter to the next.
      return CONNECTS.test(base) && LETTER.test(next) ? `\u0640${ABOVE[char]}` : char;
    })
    .join('');
}

/** Names with any Arabic run right to left, even when they open with a Latin letter or a digit. */
export const directionOf = (name: string): 'rtl' | 'auto' => (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/.test(name) ? 'rtl' : 'auto');

const CLEAR_KEY = 'chat-clear-text';
let clear = localStorage.getItem(CLEAR_KEY) === 'on';
const listeners = new Set<() => void>();
export function setClear(on: boolean) {
  clear = on;
  localStorage.setItem(CLEAR_KEY, on ? 'on' : 'off');
  listeners.forEach((listener) => listener());
}
/** Whether this device shows names and messages without heavy ornaments. */
export const useClear = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => clear
  );

const ORNAMENT = /[\u0610-\u061A\u0656-\u065F\u06D6-\u06ED\u08D3-\u08FF\u0640]/g;
const stripped = (text: string) => text.normalize('NFKC').replace(ORNAMENT, '');
// Only symbols beside letters go: a name made of symbols alone stays as it is.
const withoutSymbols = (name: string) => {
  const words = name.replace(/[^\p{L}\p{N}\p{M}\s._-]/gu, ' ').replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]/u.test(words) ? words : name;
};

/** Text as this device should show it. The owner's name keeps its ornaments in either mode. */
export const drawn = (text: string): string =>
  clear ? text.split(OWNER_NAME).map(stripped).join(joined(OWNER_NAME)) : joined(text);

/** The same for a name on its own, where decorative symbols count as ornaments too. */
export const drawnName = (name: string): string =>
  clear && name !== OWNER_NAME ? withoutSymbols(stripped(name)) : joined(name);

/** Marks and letters each font lacks. Such text is set whole in a font that has them, or its letters would part. */
const CAIRO_LACKS =
  /[\u0610-\u061A\u0620\u063B-\u063F\u0656-\u065F\u0672-\u0678\u067A-\u067D\u067F-\u0685\u0687\u0689-\u0690\u0692-\u0697\u0699-\u06A3\u06A5-\u06A8\u06AA-\u06AE\u06B0-\u06B9\u06BB-\u06BD\u06BF\u06C0\u06C4-\u06CB\u06CD-\u06D1\u06D5-\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/;
const LACKS: Record<FontId, RegExp | null> = {
  naskh: null,
  amiri: /[\u08A1-\u08AB\u08AD-\u08B5\u08BE-\u08D0\u08D2-\u08E3\u08FF]/,
  tajawal: /[\u060E-\u061A\u0620\u063B-\u063F\u0656-\u065F\u0671-\u067D\u067F-\u06A3\u06A5-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/,
  cairo: CAIRO_LACKS,
};
export const isOrnate = (text: string) => LACKS[textFont()]?.test(text) ?? false;
