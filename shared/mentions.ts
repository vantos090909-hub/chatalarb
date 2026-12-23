import { foldArabic } from './rooms.js';

const LETTER = /[\p{L}\p{N}]/u;

/**
 * Which of `keys` (folded names) the text calls with an @ sign. Names may contain spaces, so the longest
 * name that fits after each @ wins: "@سارة محمد" calls سارة محمد, not سارة.
 */
export function mentioned(text: string, keys: string[]): Set<string> {
  const folded = foldArabic(text);
  const found = new Set<string>();
  for (let at = folded.indexOf('@'); at >= 0; at = folded.indexOf('@', at + 1)) {
    let best = '';
    for (const key of keys) {
      const next = folded[at + 1 + key.length] ?? '';
      if (key.length > best.length && folded.startsWith(key, at + 1) && !LETTER.test(next)) best = key;
    }
    if (best) found.add(best);
  }
  return found;
}

export const calls = (text: string, name: string) => text.includes('@') && mentioned(text, [foldArabic(name)]).size > 0;
