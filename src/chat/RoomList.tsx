import { useMemo, useState } from 'react';
import { ChevronDown, Lock, Search, X } from 'lucide-react';
import { foldArabic, ROOM_GROUPS, ROOMS, type RoomGroup } from '../../shared/rooms';
import { canEnter } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { RoomIcon } from './RoomIcon';

type Filter = 'all' | 'busy' | RoomGroup;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'busy', label: 'نشطة' },
  { id: 'public', label: 'عامة' },
  { id: 'arab', label: 'عربية' },
  { id: 'world', label: 'دولية' },
];

interface Props {
  roomId: string;
  me: Me;
  counts: Record<string, number>;
  onOpen: (roomId: string) => void;
  onLocked: () => void;
}

export function RoomList({ roomId, me, counts, onOpen, onLocked }: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [folded, setFolded] = useState<RoomGroup[]>([]);

  const rooms = useMemo(() => {
    const wanted = foldArabic(search);
    return ROOMS.filter((room) => {
      if (filter === 'busy' ? !counts[room.id] : filter !== 'all' && room.group !== filter) return false;
      return !wanted || foldArabic(`${room.name} ${room.aliases ?? ''}`).includes(wanted);
    });
  }, [search, filter, counts]);

  // A search shows its matches even inside a folded group.
  const isFolded = (group: RoomGroup) => !search && folded.includes(group);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-3 p-3">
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
        <div className="flex flex-wrap gap-1" role="group" aria-label="تصفية الغرف">
          {FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
              className={`min-h-8 rounded-full border px-2.5 text-sm ${
                filter === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav aria-label="الغرف" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
        {rooms.length === 0 && (
          <p className="px-2 py-6 text-sm text-soft">
            {search ? 'لا توجد غرفة بهذا الاسم.' : 'لا أحد متصل في الغرف الآن.'}
          </p>
        )}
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
                  className="flex min-h-10 w-full items-center gap-2 px-2 text-sm font-medium text-gold"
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
                <ul>
                  {items.map((room) => {
                    const active = room.id === roomId;
                    const locked = !canEnter(me, room);
                    return (
                      <li key={room.id}>
                        <button
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => (locked ? onLocked() : onOpen(room.id))}
                          className={`flex min-h-12 w-full items-center gap-3 rounded-lg px-2 text-start focus-visible:-outline-offset-2 ${
                            active ? 'bg-teal-deep' : 'hover:bg-raise'
                          }`}
                        >
                          <RoomIcon roomId={room.id} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{room.name}</span>
                            {group.id !== 'arab' && <span className="block truncate text-xs text-soft">{room.hint}</span>}
                          </span>
                          {locked ? (
                            <Lock aria-label="مقفلة" className="size-4 text-dim" />
                          ) : (
                            counts[room.id] > 0 && (
                              <span className="rounded-full bg-raise px-2 text-xs leading-5 text-teal">
                                {counts[room.id]}
                                <span className="sr-only"> متصلون</span>
                              </span>
                            )
                          )}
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
