import type { Frame, Person } from '../../shared/types';
import { EMBLEMS } from '../chat/stickers';
import lion from './royal/lion.webp';
import './royal/frames.css';

/** The first owner's lion, whole and golden. */
export const Lion = () => (
  <span aria-hidden="true" className="lion">
    <img src={lion} alt="" />
    <img src={lion} alt="" />
  </span>
);

const STAFF = ['moderator', 'admin', 'advisor', 'coowner'] as const;
type RankFrame = (typeof STAFF)[number] | 'title' | 'vip';

/** The ring that comes with a rank or a royal title by itself. */
export const rankFrame = ({ role, title }: Pick<Person, 'role' | 'title'>): RankFrame | null =>
  STAFF.find((rank) => rank === role) ?? (title ? 'title' : role === 'vip' ? 'vip' : null);

/** Drawn inside the box of the picture it surrounds. */
export function PictureFrame({ frame }: { frame: Frame | RankFrame }) {
  const emblem = frame in EMBLEMS ? EMBLEMS[frame as Frame] : null;
  return (
    <span aria-hidden="true" data-frame={frame} className={`frame frame-${frame}`}>
      <span className="frame-ring" />
      {frame === 'lion' ? <Lion /> : emblem && <img src={emblem} alt="" className="frame-emblem" />}
    </span>
  );
}
