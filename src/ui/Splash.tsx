import { useEffect, useState } from 'react';
import { app } from '../lib/site';

/** How long the map stays before it fades. */
const SHOWN_MS = 1000;
const FADE_MS = 250;

/** The outline of the Arab League countries, drawn from Natural Earth's public domain map (1:50m). */
const ARAB_WORLD =
  'M336 17l14-5 2 0 0 2 1-1 4 0 3 7 8-5 1 3-9 9 2 4 5 4 2 5-14 15 3 5 5 1 1 2 3-1 3 5 3 1 10 4 13-1 24 7 7 13 27 7 16 9 7-3 5-7-2-11 3-5 6-5 13-5 7 0 11 4 0 4 3 2 20 3 3 4 3 2 7-1 17 3 23 7 14-6 3-2 6-2-4 2 5 0 1-2 6 2 4-1 4 2-3-2-2 3 4 3 2-2 0-1 5 3 13-1 7-2 3-4-3 5 9 23-9 24-12-11-9-19-3 4 7 15 8 9 6 17 15 29 8 7-3 0-1 2 3 11 15 13 0 6 4 6-1 2 1 12 3 17 15 11-5 6-9 3-2 4-5 0-1 10-6 16 1 12-5 20-6 2-7 10-2 13-2 2-3-2-2 3-4 16-2 0 0-10-10-7 1-20-6 0 0 3-8 0 3 4 1 8-15 18-6 0-9-7-5 3-2 4-6 2-2 4-10 0-2-4-16 2-9-9-1-4-8 1-5 8-4 12-4 3-8-2-1-4 2-10-10-15 1-5-4-3-2-13-8-4 5-7-1-6 5-5-2-5 7-9 0-5 2-2 11 0 0-51-101-53-13 6-9 5-10-8-19-4-56 35-21 19-21 5-12 1-2-1 2-4-2-6-17-6-7-7-1-4-75-52-23 0 13 113 3 4-2 11-46 0-3-3-1 3-16 1-3 3-7-6-3 3-2 7-2 2-3-1-11-11-3-6-6-1-8-7-22 2-3 9 0-10 6-17-2-15-4-5 2-2-1 0 3-10-9-11-2 3 1-8 1-6 7-10 7-16-2 2 1-3 12-11 2-10 4-11 11-7 8-15 18-6 17-14 6-10 1-5-3-3 1-10 6-9 1-6 9-9 21-10 12-24 8-2 0 4 8 5 16 0 5-2 2 3 8 1 7-1 15-9 5 0 5-5 12-4 17-1 15-4 12 0 7 3 15-6 6 2 3 0 0-2 9 3zM900 290l-10 5-1 9-8 4-28 9-9 8-9 0-15 8-14 2-8 7-13 3-7-1-3-8 1-6-5-17-3-4 2-1 0-14-7-14-7-6-6-11-6-15-13-8-6-8-4-12 1-10-7-15-7-6-5-2-5-7 0-6-25-37-7 0 4-18 1-3 6-25-8 1 4-5-3-1 0-5 3-5 5 2 0-3 3-1 1-10-6 5-4 0 11-21-2-13 1-4 3 1 3-5 4-1-2-3 2-4 10 2 9-4 8 3 7 0 17-5 10 0 9-3 2 3 5-4 12 2 5-1 2 4 6-2 8 15 12 4-4 2 2 6-8 8-1 8 7 7 2 7 15 7 6 8-2 11 5 0 0 7 6 7-7 0 2 5-2 0-3 3 4 0 5 11 5 11 17 14-2 0 2 5-1 5 9 16-1-9 3-7 4-3 3 4 1 11-4 6 2 1-2 3 4 0 2 1 1 3 4 1 6-3 15 1 4-1 25-26 4-3-2 9 2 9 9 14 21 6 8 11 5 2 0 4-17 25-3-1-1-2-4 5-2 7 2 9-13 4-5 10-12 2-5 11-13 1zM754 537l-7-11-1-49 12-16 2-2 10-3 9-7 18-1 38-41-12 0-38-14-7-5-8-11-2-5 3-6-14 1 0-10 7-10 4 1 6-5 3 9-11 7 9 1 8 9 7 5 7 0 11-5 9 1 11-6 19-1 15-4 9-6 6 2-3 19 2-2 2 2-5 1-2 13-12 19-10 24-14 23-14 16-10 11-30 22-22 25zM908 344l10 1-10 4-5-3 2-3zM971 242l-1-1 3-5 1 2z';

/** The map of the Arab world with the name of the chat, for one second, while the chat loads behind it. */
export function Splash() {
  const [phase, setPhase] = useState<'shown' | 'fading' | 'gone'>(() => (app().splash ? 'shown' : 'gone'));
  useEffect(() => {
    if (phase === 'gone') return;
    const timer = setTimeout(() => setPhase(phase === 'shown' ? 'fading' : 'gone'), phase === 'shown' ? SHOWN_MS : FADE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === 'gone') return null;
  return (
    <div
      data-splash={phase}
      style={{ transitionDuration: `${FADE_MS}ms` }}
      className={`lattice fixed inset-0 z-[100] grid place-content-center justify-items-center gap-8 bg-night px-6 transition-opacity ${phase === 'fading' ? 'pointer-events-none opacity-0' : ''}`}
    >
      <svg viewBox="0 0 1000 534" role="img" aria-label="خريطة الوطن العربي" className="splash-map w-[min(88vw,44rem)]">
        <path pathLength="1" d={ARAB_WORLD} />
      </svg>
      <p className="text-center font-kufi text-5xl leading-snug text-gold [overflow-wrap:anywhere] sm:text-7xl">{app().name}</p>
    </div>
  );
}
