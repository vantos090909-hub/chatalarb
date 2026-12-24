import { Users } from 'lucide-react';

/** How many people are in a room now, empty rooms included. */
export const RoomCount = ({ count }: { count: number }) => (
  <span className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-raise px-1.5 text-xs font-bold leading-5 tabular-nums ${count > 0 ? 'text-teal' : 'text-dim'}`}>
    <Users aria-hidden="true" className="size-3" />
    {count}
    <span className="sr-only"> في الغرفة</span>
  </span>
);
