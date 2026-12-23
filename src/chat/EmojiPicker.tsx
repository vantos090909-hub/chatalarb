import { useState } from 'react';
import { EMOJI_GROUPS, recentEmoji, rememberEmoji } from './emoji';

export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  // Read once per opening, so the row does not move under the finger.
  const [recent] = useState(recentEmoji);
  const [groupId, setGroupId] = useState(recent.length ? 'recent' : EMOJI_GROUPS[0].id);
  const tabs = [...(recent.length ? [{ id: 'recent', label: 'الأخيرة', items: recent }] : []), ...EMOJI_GROUPS];
  const group = tabs.find((tab) => tab.id === groupId) ?? tabs[0];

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
      <div className="grid h-44 grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] content-start overflow-y-auto overscroll-contain p-2">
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
