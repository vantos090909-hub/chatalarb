import { useState } from 'react';
import { LoaderCircle, Play, Radio, Square, Volume2 } from 'lucide-react';
import { STATION_COUNTRIES, type Station } from '../../shared/radio';
import { play, setVolume, stop, useRadio } from '../lib/radio';
import { useData } from '../lib/useData';
import { ErrorLine } from '../ui/Dialog';
import { Popup } from '../ui/Popup';

/** The radio at the left end of the bottom bar, and the stations that open above it. */
export function RadioPlayer({ tab }: { /** The look of a button on that bar. */ tab: string }) {
  const [open, setOpen] = useState(false);
  const { status } = useRadio();
  const on = status === 'playing' || status === 'loading';
  return (
    <div className="relative flex min-w-fit flex-1 sm:max-w-52">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-label={on ? 'الراديو، يعمل الآن' : 'الراديو'}
        className={`${tab} ${on || open ? 'text-gold' : 'text-soft'}`}
      >
        <Radio aria-hidden="true" className={`size-5.5 short:size-4 ${status === 'playing' ? 'animate-pulse' : ''}`} />
        <span>الراديو</span>
      </button>
      {open && <Stations onClose={() => setOpen(false)} />}
    </div>
  );
}

function Stations({ onClose }: { onClose: () => void }) {
  const { data, error } = useData<{ stations: Station[] }>('radio');
  const { station: current, status, volume } = useRadio();
  const on = status === 'playing' || status === 'loading';

  return (
    <Popup label="الراديو" onClose={onClose} className="bottom-full end-0 mb-1 flex max-h-[min(26rem,calc(var(--app-height,100dvh)-9rem))] w-72 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <ErrorLine>{error}</ErrorLine>
        {!data && !error && <p role="status" className="px-3 py-6 text-sm text-soft">جارٍ تحميل القنوات…</p>}
        {STATION_COUNTRIES.map(({ id, label }) => {
          const stations = data?.stations.filter(({ country }) => country === id) ?? [];
          if (stations.length === 0) return null;
          return (
            <section key={id}>
              <h3 className="px-3 pb-1 pt-2 text-sm font-medium text-gold">{label}</h3>
              <ul>
                {stations.map((station) => {
                  const chosen = current?.url === station.url && status !== 'off';
                  return (
                    <li key={station.id}>
                      <button
                        type="button"
                        aria-pressed={chosen && on}
                        onClick={() => (chosen && on ? stop() : play(station))}
                        className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start hover:bg-panel focus-visible:-outline-offset-2 ${chosen ? 'bg-panel font-bold text-gold' : ''}`}
                      >
                        {chosen && status === 'loading' ? (
                          <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin" />
                        ) : chosen && status === 'playing' ? (
                          <Square aria-hidden="true" fill="currentColor" className="size-4 shrink-0" />
                        ) : (
                          <Play aria-hidden="true" fill="currentColor" className="size-4 shrink-0 text-teal" />
                        )}
                        <span className="min-w-0 truncate">{station.name}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <div className="mt-1 shrink-0 space-y-1 border-t border-line p-2">
        <p role="status" className={`px-1 text-sm ${status === 'failed' ? 'text-rose' : 'text-soft'}`}>
          {
            {
              off: 'اختر قناة لتسمعها أثناء الدردشة.',
              loading: `جارٍ الاتصال بـ${current?.name}…`,
              playing: `تسمع الآن ${current?.name}`,
              failed: `${current?.name} لا تبث الآن. جرّب قناة أخرى.`,
            }[status]
          }
        </p>
        <div className="flex items-center gap-2">
          <Volume2 aria-hidden="true" className="size-5 shrink-0 text-soft" />
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label="صوت الراديو"
            onChange={(event) => setVolume(Number(event.target.value))}
            className="h-9 min-w-0 flex-1 accent-gold"
          />
          <button type="button" onClick={stop} disabled={!on} className="btn btn-quiet !min-h-9 !px-3 text-sm">
            إيقاف
          </button>
        </div>
      </div>
    </Popup>
  );
}
