import { useEffect, useRef, useState } from 'react';
import type { Message } from '../../shared/types';
import { Name } from '../ui/PersonName';
import { stickerOf, type Sticker } from './stickers';

const SHOWN_MS = 3200;
/** Gifts waiting for their turn; more than this at once are only seen in the conversation. */
const WAITING = 3;
/** Older ones arrive together with newer messages after a break, and are not played. */
const RECENT_MS = 20_000;

interface Gift {
  id: string;
  from: string;
  sticker: Sticker;
}

/** Plays a gift someone just sent to the room, large and clear over the whole screen. Presses pass through it. */
export function GiftLayer({ messages, ready }: { messages: Message[]; ready: boolean }) {
  const seen = useRef<Set<string> | null>(null);
  const [gifts, setGifts] = useState<Gift[]>([]);

  useEffect(() => {
    if (!ready) return;
    const before = seen.current;
    seen.current = new Set(messages.map(({ id }) => id));
    // What was said before this room opened stays where it is.
    if (!before || document.hidden) return;
    const newest = Date.parse(messages[messages.length - 1]?.createdAt ?? '');
    const added = messages.flatMap(({ id, kind, body, sender, createdAt }): Gift[] => {
      const sticker = kind === 'text' && !before.has(id) ? stickerOf(body) : undefined;
      return sticker?.gift && newest - Date.parse(createdAt) < RECENT_MS ? [{ id, from: sender.name, sticker }] : [];
    });
    if (added.length > 0) setGifts((waiting) => [...waiting, ...added].slice(0, WAITING));
  }, [messages, ready]);

  const gift = gifts[0];
  useEffect(() => {
    if (!gift) return;
    const timer = setTimeout(() => setGifts((waiting) => waiting.slice(1)), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [gift]);

  if (!gift) return null;
  const { label, moving, still } = gift.sticker;
  return (
    <div key={gift.id} role="status" data-gift={gift.sticker.emoji} className="gift pointer-events-none fixed inset-0 z-40 grid place-content-center justify-items-center">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={still} />
        <img src={moving} alt="" className="gift-picture size-[min(76vw,52vh,24rem)] max-w-none" />
      </picture>
      <p className="gift-name max-w-[88vw] truncate text-center text-xl font-bold text-gold">
        <Name>{gift.from}</Name> يهدي الغرفة: {label}
      </p>
    </div>
  );
}
