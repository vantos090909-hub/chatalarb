import { Crown, Gamepad2, Globe2, MessagesSquare, Music4, Zap, type LucideIcon } from 'lucide-react';
import { FLAGS } from './flags';

const ICONS: Record<string, LucideIcon> = {
  general: MessagesSquare,
  vip: Crown,
  youth: Zap,
  music: Music4,
  games: Gamepad2,
  world: Globe2,
};

export function RoomIcon({ roomId }: { roomId: string }) {
  if (FLAGS[roomId]) {
    return <img src={FLAGS[roomId]} alt="" className="h-5 w-[1.65rem] shrink-0 rounded-[3px] object-cover ring-1 ring-white/15" />;
  }
  const Icon = ICONS[roomId] ?? MessagesSquare;
  return (
    <span className="grid w-[1.65rem] shrink-0 place-items-center">
      <Icon aria-hidden="true" className={`size-5 ${roomId === 'vip' ? 'text-gold' : 'text-teal'}`} />
    </span>
  );
}
