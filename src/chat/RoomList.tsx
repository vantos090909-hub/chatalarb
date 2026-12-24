import { useMemo, useState } from 'react';
import { ChevronDown, Crown, KeyRound, Lock, Search, X } from 'lucide-react';
import { foldArabic, ROOM_GROUPS, type Room, type RoomGroup } from '../../shared/rooms';
import { canEnter } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { RoomCount } from './RoomCount';
import { RoomIcon } from './RoomIcon';

interface Props {
  rooms: Room[];
  roomId: string;
  me: Me;
  counts: Record<string, number>;
  onOpen: (roomId: string) => void;
  onLocked: () => void;
}

export function RoomList({ rooms: all, roomId, me, counts, onOpen, onLocked }: Props) {
  const [search, setSearch] = useState('');
  const [folded, setFolded] = useState<RoomGroup[]>([]);

  const rooms = useMemo(() => {
    const wanted = foldArabic(search);
    return wanted ? all.filter((room) => foldArabic(`${room.name} ${room.aliases}`).includes(wanted)) : all;
  }, [all, search]);

  // A search shows its matches even inside a folded group.
  const isFolded = (group: RoomGroup) => !search && folded.includes(group);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="p-2">
        <div className="relative">
          <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث عن غرفة أو بلد"
            aria-label="بحث في الغرف"
            className="field !ps-9 [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="مسح البحث"
              className="absolute end-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center text-dim hover:text-ink"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
      </div>

      <nav aria-label="الغرف" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
        {rooms.length === 0 && <p className="px-2 py-6 text-sm text-soft">لا توجد غرفة بهذا الاسم.</p>}
        {ROOM_GROUPS.map((group) => {
          const items = rooms.filter((room) => room.group === group.id);
          if (items.length === 0) return null;
          const closed = isFolded(group.id);
          return (
            <section key={group.id} className="mb-2">
              <h3>
                <button
                  type="button"
                  aria-expanded={!closed}
                  onClick={() => setFolded(closed ? folded.filter((id) => id !== group.id) : [...folded, group.id])}
                  className="flex min-h-8 w-full items-center gap-2 px-2 text-sm font-medium text-gold"
                >
                  {group.label}
                  <span className="text-dim">{items.length}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`ms-auto size-4 text-dim transition-transform ${closed ? 'rotate-90' : ''}`}
                  />
                </button>
              </h3>
              {!closed && (
                <ul className="grid grid-cols-3 gap-1.5 px-0.5">
                  {items.map((room) => {
                    const active = room.id === roomId;
                    const locked = !canEnter(me, room);
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => (locked ? onLocked() : onOpen(room.id))}
                          title={room.hint || undefined}
                          className={`relative flex h-16 w-full flex-col items-start justify-between rounded-lg border p-1.5 text-start focus-visible:-outline-offset-2 ${
                            active ? 'border-teal bg-teal-deep' : 'border-line bg-panel hover:bg-raise'
                          }`}
                        >
                          <span className="flex items-center gap-0.5">
                            <RoomIcon room={room} />
                            {room.guarded && <KeyRound role="img" aria-label="تفتح بكلمة سر" className="size-3.5 shrink-0 text-gold" />}
                            {room.locked && <Lock role="img" aria-label="مقفلة، للقراءة فقط" className="size-3.5 shrink-0 text-dim" />}
                            {locked && <Crown role="img" aria-label="للأعضاء المميزين" className="size-4 shrink-0 text-dim" />}
                          </span>
                          <span className="line-clamp-2 text-xs font-bold leading-snug [overflow-wrap:anywhere]">{room.name}</span>
                          <span className="absolute end-1 top-1 leading-none"><RoomCount count={counts[room.id] ?? 0} /></span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </nav>
    </div>
  );
}
