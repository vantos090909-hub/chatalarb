import { useEffect, useState } from 'react';
import type { Person } from '../../shared/types';
import { DIAMOND_LEVEL, isOwner, isStaff } from '../../shared/rules';
import { display } from '../lib/display';
import { PictureFrame, rankFrame } from './PictureFrame';
import crown from './royal/crown.svg';
import diamond from './royal/diamond.svg';

const STAR = 'M50 3 63.8 16.8H83.2V36.2L97 50 83.2 63.8V83.2H63.8L50 97 36.2 83.2H16.8V63.8L3 50 16.8 36.2V16.8H36.2Z';

/** Large line ornament built from the same eight-pointed star as the level badge. */
export function Khatam({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="0.5" className={className} aria-hidden="true">
      <path d={STAR} />
      <path d={STAR} transform="rotate(22.5 50 50) scale(.86) translate(8.1 8.1)" />
      <path d={STAR} transform="translate(20 20) scale(.6)" />
      <path d={STAR} transform="rotate(22.5 50 50) translate(28 28) scale(.44)" />
      <circle cx="50" cy="50" r="11" />
    </svg>
  );
}

/** The same star as a CSS shape, for profile pictures. */
const STAR_CLIP = `polygon(${[
  [50, 3], [63.8, 16.8], [83.2, 16.8], [83.2, 36.2], [97, 50], [83.2, 63.8], [83.2, 83.2], [63.8, 83.2],
  [50, 97], [36.2, 83.2], [16.8, 83.2], [16.8, 63.8], [3, 50], [16.8, 36.2], [16.8, 16.8], [36.2, 16.8],
]
  .map(([x, y]) => `${x}% ${y}%`)
  .join(',')})`;

interface Props {
  person: Pick<Person, 'points' | 'role' | 'title' | 'avatarId' | 'frame' | 'away'>;
  online?: boolean;
  /** Without the crown or diamond, where something else sits on top. */
  bare?: boolean;
  className?: string;
}

/**
 * A person's level inside an eight-pointed star: teal up to level 9, gold from 10 and for VIPs and titles, solid gold for staff.
 * With a profile picture the star frames the picture and the level moves to a small tag. Owners and royal titles wear a
 * crown on top, and people from level 20 a diamond, as far as the matrix has them switched on.
 */
export function LevelStar({ person: { points, role, title, avatarId, frame, away }, online, bare, className = 'size-8' }: Props) {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [avatarId]);

  const picture = avatarId && !broken ? `/api/avatar/${avatarId}` : null;
  // A guest shows a figure until the owner gives them a level.
  const guest = role === 'guest' && points === 0;
  const staff = isStaff(role);
  const gold = staff || role === 'vip' || title !== null || points >= 10;
  const shape = guest
    ? 'fill-raise stroke-dim'
    : staff
      ? 'fill-gold stroke-gold'
      : gold
        ? 'fill-gold-deep stroke-gold'
        : 'fill-teal-deep stroke-teal';
  const { crown: crowns, diamonds } = display();
  const crowned = isOwner(role) || (title !== null && crowns);
  const jewel = bare ? null : crowned ? crown : diamonds && role !== 'guest' && points >= DIAMOND_LEVEL ? diamond : null;
  // A frame someone was given by hand comes before the one of their rank.
  const worn = frame ?? rankFrame({ role, title });
  const label = guest ? 'زائر' : `المستوى ${points}`;
  const digits = String(points).length;

  return (
    <span className={`relative inline-block shrink-0 ${className}`}>
      {picture && (
        <img src={picture} alt="" onError={() => setBroken(true)} style={{ clipPath: STAR_CLIP }} className="absolute inset-0 size-full object-cover" />
      )}
      <svg viewBox="0 0 100 100" role="img" aria-label={label} className="relative size-full">
        <path d={STAR} strokeWidth="5" strokeLinejoin="round" className={picture ? shape.replace(/fill-\S+/, 'fill-none') : shape} />
        {!picture && guest && (
          <g className="fill-soft">
            <circle cx="50" cy="42" r="10" />
            <path d="M31 70c2-12 9-17 19-17s17 5 19 17z" />
          </g>
        )}
        {!picture && !guest && (
          <text
            x="50"
            y="51"
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={digits > 3 ? 24 : digits > 2 ? 31 : 40}
            fontWeight="700"
            className={staff ? 'fill-night' : 'fill-ink'}
          >
            {points}
          </text>
        )}
      </svg>
      {jewel && (
        <img
          src={jewel}
          alt=""
          className={`pointer-events-none absolute start-1/2 translate-x-1/2 drop-shadow-[0_1px_1px_rgb(0_0_0/0.6)] ${jewel === crown ? '-top-[22%] w-[56%]' : '-top-[14%] w-[34%]'}`}
        />
      )}
      {picture && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-1 start-1/2 translate-x-1/2 rounded-full border border-deep px-1.5 text-tiny font-bold leading-4 ${
            staff ? 'bg-gold text-night' : gold ? 'bg-gold-deep text-gold' : 'bg-teal-deep text-ink'
          }`}
        >
          {points}
        </span>
      )}
      {worn && <PictureFrame frame={worn} />}
      {online && (
        <span className={`absolute bottom-0 end-0 size-2 rounded-full ring-1 ring-deep ${away ? 'bg-[#e8a33d]' : 'bg-[#6fdc8c]'}`}>
          <span className="sr-only">{away ? 'بعيد مؤقتاً' : 'متصل'}</span>
        </span>
      )}
    </span>
  );
}
