import { foldArabic } from './rooms.js';

const LETTER = /[\p{L}\p{N}]/u;
// What Arabic attaches to a word: "والكلمة", "بكلمتهم".
const BEFORE = /^[وف]?[بكل]?(ال|ل)?$/;
const AFTER = /^(ه|ها|هم|هن|ك|كم|ي|نا|ين|ون|ات)?$/;

const isLink = (key: string) => /\S[./]\S/.test(key);

/** The form a banned word or link is stored and compared in. */
export function termKey(term: string): string {
  const key = foldArabic(term);
  return isLink(key) ? key.replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '') : key;
}

/** The folded runs of characters in text that match `kind`. */
function runs(text: string, kind: RegExp): string[] {
  const found: string[] = [];
  let open: string | null = null;
  for (const char of text) {
    const key = foldArabic(char);
    // Marks and stretching fold to nothing; they belong to the word around them.
    const attached = key === '' && !/\s/.test(char);
    if (kind.test(char) || (attached && open !== null)) open = (open ?? '') + key;
    else if (open !== null) {
      found.push(open);
      open = null;
    }
  }
  if (open !== null) found.push(open);
  return found;
}

function wordMatches(word: string, term: string): boolean {
  for (let at = word.indexOf(term); at >= 0; at = word.indexOf(term, at + 1)) {
    if (BEFORE.test(word.slice(0, at)) && AFTER.test(word.slice(at + term.length))) return true;
  }
  return false;
}

/** Whether text has a banned word or link. Whole words only, so "كسر" is safe when a shorter word inside it is banned. */
export function hasBanned(text: string, terms: string[]): boolean {
  const links = terms.filter(isLink);
  if (links.length > 0) {
    for (const key of runs(text, /\S/)) {
      const hit = links.some((link) => {
        const at = key.indexOf(link);
        return at >= 0 && !LETTER.test(key[at - 1] ?? '') && !/[\p{L}\p{N}-]/u.test(key[at + link.length] ?? '');
      });
      if (hit) return true;
    }
  }

  const phrases = terms
    .filter((term) => !isLink(term))
    .map((term) => term.split(/[^\p{L}\p{N}]+/u).filter(Boolean))
    .filter((phrase) => phrase.length > 0);
  const words = runs(text, LETTER).map((key) => ({
    key,
    // "كلمممممة" is the same word written to slip past the list.
    plain: /(.)\1\1/u.test(key) ? key.replace(/(.)\1+/gu, '$1') : key,
  }));
  return words.some((_, index) =>
    phrases.some(
      (phrase) =>
        index + phrase.length <= words.length &&
        phrase.every((part, offset) => {
          const { key, plain } = words[index + offset];
          return wordMatches(key, part) || wordMatches(plain, part);
        })
    )
  );
}
