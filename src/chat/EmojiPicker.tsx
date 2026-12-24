import { useState } from 'react';
import { EMOJI_GROUPS, recentEmoji, rememberEmoji } from './emoji';
import { STICKERS } from './stickers';

const MOVING = 'moving';

/** `onSticker` sends a moving picture at once; `onPick` only writes the emoji. */
export function EmojiPicker({ onPick, onSticker }: { onPick: (emoji: string) => void; onSticker: (emoji: string) => void }) {
  // Read once per opening, so the row does not move under the finger.
  const [recent] = useState(recentEmoji);
  const [groupId, setGroupId] = useState(recent.length ? 'recent' : EMOJI_GROUPS[0].id);
  const tabs = [{ id: MOVING, label: 'هدايا متحركة', items: [] }, ...(recent.length ? [{ id: 'recent', label: 'الأخيرة', items: recent }] : []), ...EMOJI_GROUPS];
  const group = tabs.find((tab) => tab.id === groupId) ?? tabs[1];

  return (
    <div className="animate-rise border-t border-line bg-deep">
      <div role="group" aria-label="أقسام الإيموجي" className="flex gap-1 overflow-x-auto px-2 pt-2 [scrollbar-width:none]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={tab.id === group.id}
            onClick={() => setGroupId(tab.id)}
            className={`min-h-9 shrink-0 rounded-full px-3 text-sm ${
              tab.id === group.id ? 'bg-raise text-gold' : 'text-soft hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {group.id === MOVING && (
        <div className="grid h-44 grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] content-start gap-1 overflow-y-auto overscroll-contain p-2">
          {STICKERS.map(({ emoji, label, still }) => (
            <button key={emoji} type="button" onClick={() => onSticker(emoji)} aria-label={`إرسال ${label}`} className="flex flex-col items-center rounded-lg py-1 text-xs text-soft hover:bg-raise focus-visible:-outline-offset-2">
              <img src={still} alt="" className="size-12" />
              {label}
            </button>
          ))}
        </div>
      )}
      <div hidden={group.id === MOVING} className="grid h-44 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] content-start overflow-y-auto overscroll-contain p-2">
        {group.items.map((emoji) => (
          <button
            key={emoji}
            type="button"
            onClick={() => {
              rememberEmoji(emoji);
              onPick(emoji);
            }}
            className="grid h-11 place-items-center rounded-lg text-2xl leading-none hover:bg-raise focus-visible:-outline-offset-2"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
