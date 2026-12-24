import { useLayoutEffect, useRef, useState } from 'react';
import { Flag, MessageCircle, UserRound } from 'lucide-react';
import type { Person } from '../../shared/types';
import { Name } from '../ui/PersonName';
import { MenuItem, Popup } from '../ui/Popup';

export interface QuickTarget {
  person: Person;
  /** The picture that was pressed, in window coordinates. */
  box: DOMRect;
}

interface Props {
  target: QuickTarget;
  onClose: () => void;
  onMessage: () => void;
  onProfile: () => void;
  onReport: () => void;
}

const WIDTH = 208;

/** Opens beside a picture in the room, and stays inside the screen wherever that picture is. */
export function QuickMenu({ target: { person, box }, onClose, onMessage, onProfile, onReport }: Props) {
  const anchor = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number }>();

  useLayoutEffect(() => {
    const frame = anchor.current!.offsetParent!.getBoundingClientRect();
    const height = anchor.current!.querySelector('[role=group]')!.getBoundingClientRect().height;
    const fit = (wanted: number, size: number, room: number) => Math.max(8, Math.min(wanted, room - size - 8));
    setPlace({
      left: fit(box.left > frame.width / 2 ? box.right - frame.left - WIDTH : box.left - frame.left, WIDTH, frame.width),
      top: fit(box.bottom - frame.top + 6, height, frame.height),
    });
  }, [box]);

  const then = (act: () => void) => () => {
    onClose();
    act();
  };
  return (
    <div ref={anchor} style={{ left: place?.left ?? 0, top: place?.top ?? 0, width: WIDTH, visibility: place ? undefined : 'hidden' }} className="absolute z-50 h-0">
      <Popup label={`خيارات ${person.name}`} onClose={onClose} className="inset-x-0 top-0">
        <p className="border-b border-line px-3 pb-1.5 pt-1 text-sm font-bold text-gold"><Name className="name-line block">{person.name}</Name></p>
        <ul className="pt-1">
          <MenuItem icon={MessageCircle} label="محادثة خاصة" onClick={then(onMessage)} />
          <MenuItem icon={UserRound} label="الملف الشخصي" onClick={then(onProfile)} />
          <MenuItem icon={Flag} label="شكوى" danger onClick={then(onReport)} />
        </ul>
      </Popup>
    </div>
  );
}
