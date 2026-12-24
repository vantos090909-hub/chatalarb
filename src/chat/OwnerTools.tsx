import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Play, Plus, Square, Trash2, X } from 'lucide-react';
import { roomLabel } from '../../shared/rooms';
import { STATION_COUNTRIES, STATION_NAME_MAX, STATIONS_LIMIT, type Station } from '../../shared/radio';
import { ROLE_LABELS, TITLES } from '../../shared/rules';
import { TONE_EVENTS, TONES, type ToneEvent, type ToneId, type Tones } from '../../shared/tones';
import type { Look, Person, Subscriptions } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import { dateText } from '../lib/dates';
import type { ChatEngine } from '../lib/engine';
import { play, stop, useRadio } from '../lib/radio';
import { findRoom } from '../lib/rooms';
import { rememberEntryLook, useEntryLook } from '../lib/site';
import { ring } from '../lib/sound';
import { ErrorLine, useAction } from '../ui/Dialog';
import { SaveBar } from '../ui/SaveBar';
import { LookEditor } from './LookEditor';
import { PersonRow } from './PersonRow';

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="px-2 py-2 text-sm font-medium text-gold">{children}</h3>
);

/** Every rented room, title and rank, soonest to end first. Changes are made in the member's profile. */
export function SubscriptionList({ onProfile, paused }: { onProfile: (person: Person) => void; paused: boolean }) {
  const [data, setData] = useState<Subscriptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (paused) return;
    get<Subscriptions>('subscriptions')
      .then(setData)
      .catch((cause) => setError(errorText(cause)));
  }, [paused]);

  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <p role="status" className="px-2 text-sm text-soft">جارٍ التحميل…</p>;
  return (
    <div className="space-y-4">
      <p className="px-2 text-sm leading-relaxed text-soft">افتح ملف الشخص لتأجيره غرفة، أو لتجديد رتبة أو لقب أو تأجير أو إنهائه. ينتهي كل منها وحده في موعده.</p>
      <section>
        <Heading>الغرف المؤجرة ({data.rentals.length})</Heading>
        {data.rentals.length === 0 && <p className="px-2 text-sm text-soft">لا غرف مؤجرة الآن.</p>}
        <ul>
          {data.rentals.map(({ person, roomId, endsAt, dailyPoints, usedToday }) => {
            const room = findRoom(roomId);
            return (
              <PersonRow
                key={roomId}
                person={person}
                detail={`${room ? roomLabel(room) : ''} حتى ${dateText(endsAt)} · نقاط اليوم ${usedToday}/${dailyPoints}`}
                onOpen={onProfile}
              />
            );
          })}
        </ul>
      </section>
      <section>
        <Heading>الألقاب الملكية ({data.titles.length})</Heading>
        {data.titles.length === 0 && <p className="px-2 text-sm text-soft">لا ألقاب ممنوحة الآن.</p>}
        <ul>
          {data.titles.map(({ person, endsAt }) => (
            <PersonRow key={person.id} person={person} detail={`${person.title ? TITLES[person.title].label : ''}${endsAt ? ` حتى ${dateText(endsAt)}` : ''}`} onOpen={onProfile} />
          ))}
        </ul>
      </section>
      <section>
        <Heading>الرتب والعضويات ({data.ranks.length})</Heading>
        {data.ranks.length === 0 && <p className="px-2 text-sm text-soft">لا رتب ممنوحة بعد.</p>}
        <ul>
          {data.ranks.map(({ person, endsAt }) => (
            <PersonRow key={person.id} person={person} detail={`${ROLE_LABELS[person.role]} · ${endsAt ? `حتى ${dateText(endsAt)}` : 'بلا انتهاء'}`} onOpen={onProfile} />
          ))}
        </ul>
      </section>
    </div>
  );
}

/** Words and links that stop a message, a name or a profile text from being saved. */
export function BannedTerms() {
  const [terms, setTerms] = useState<string[] | null>(null);
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();

  const load = useCallback(async () => setTerms((await get<{ terms: string[] }>('terms')).terms), []);
  useEffect(() => void run(load), [load]);

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const added = text.split(/[\n،,]+/).map((term) => term.trim()).filter(Boolean);
      setTerms((await post<{ terms: string[] }>('terms', { terms: added })).terms);
      setText('');
    });
  }

  return (
    <section className="px-2">
      <form onSubmit={submit} className="space-y-2">
        <label className="flex flex-col gap-1.5 text-sm leading-relaxed text-soft">
          كلمات أو روابط، كل واحدة في سطر. لا تُرسل أي رسالة فيها واحدة منها، ولا تُقبل في الأسماء والملفات.
          <textarea rows={3} value={text} onChange={(event) => setText(event.target.value)} placeholder="example.com" className="field resize-none" />
        </label>
        <button type="submit" disabled={busy || !text.trim()} className="btn btn-main w-full">إضافة إلى المحظورات</button>
        <ErrorLine>{error}</ErrorLine>
      </form>
      {terms?.length === 0 && <p className="mt-4 text-sm text-soft">القائمة فارغة.</p>}
      <ul className="mt-4 flex flex-wrap gap-2">
        {terms?.map((term) => (
          <li key={term} className="flex min-h-10 items-center rounded-full border border-line ps-3 text-sm">
            <bdi className="[overflow-wrap:anywhere]">{term}</bdi>
            <button
              type="button"
              disabled={busy}
              aria-label={`حذف ${term} من المحظورات`}
              onClick={() => run(async () => setTerms((await post<{ terms: string[] }>('terms/remove', { term })).terms))}
              className="grid size-10 place-items-center rounded-full text-dim hover:text-rose"
            >
              <X className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The colour and picture behind the entry screen. */
export function EntryLook() {
  const saved = useEntryLook();
  const [changed, setChanged] = useState<Look | null>(null);
  const look = changed ?? saved;
  if (!look) return <p role="status" className="px-2 text-sm text-soft">جارٍ التحميل…</p>;
  return (
    <section className="space-y-3 px-2">
      <p className="text-sm leading-relaxed text-soft">اللون والصورة خلف شاشة الدخول، كما يراها كل من يفتح الموقع.</p>
      <LookEditor
        look={look}
        onSaved={(next) => {
          setChanged(next);
          rememberEntryLook(next);
        }}
      />
    </section>
  );
}

/** Names, countries and stream addresses of the radio stations. */
export function RadioStations() {
  const [stations, setStations] = useState<Station[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { busy, error, run } = useAction();
  const radio = useRadio();
  useEffect(() => void run(async () => setStations((await get<{ stations: Station[] }>('radio')).stations)), []);

  if (!stations) return error ? <ErrorLine>{error}</ErrorLine> : <p role="status" className="px-2 text-sm text-soft">جارٍ التحميل…</p>;

  const change = (next: Station[]) => {
    setSaved(false);
    setDirty(true);
    setStations(next);
  };
  const patch = (id: string, part: Partial<Station>) => change(stations.map((station) => (station.id === id ? { ...station, ...part } : station)));
  const save = (list: Station[]) =>
    run(async () => {
      setStations((await post<{ stations: Station[] }>('radio', { stations: list })).stations);
      setSaved(true);
      setDirty(false);
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save(stations);
      }}
      className="space-y-3 px-2"
    >
      <p className="text-sm leading-relaxed text-soft">رابط البث يبدأ بـ https://. جرّب القناة قبل الحفظ، ثم احفظ القائمة كلها.</p>
      <ul className="space-y-3">
        {stations.map((station) => {
          const playing = radio.station?.url === station.url && (radio.status === 'playing' || radio.status === 'loading');
          return (
            <li key={station.id} className="space-y-2 rounded-xl border border-line p-3">
              <div className="flex gap-2">
                <input value={station.name} required maxLength={STATION_NAME_MAX} aria-label="اسم القناة" placeholder="اسم القناة" onChange={(event) => patch(station.id, { name: event.target.value })} className="field min-w-0 flex-1 !py-2" />
                <select value={station.country} aria-label="بلد القناة" onChange={(event) => patch(station.id, { country: event.target.value as Station['country'] })} className="field !w-auto shrink-0 !py-2">
                  {STATION_COUNTRIES.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select>
              </div>
              <div className="flex items-center gap-1">
                <input type="url" dir="ltr" value={station.url} required pattern="https://.+" title="رابط يبدأ بـ https://" aria-label="رابط البث" placeholder="https://" onChange={(event) => patch(station.id, { url: event.target.value })} className="field min-w-0 flex-1 !py-2" />
                <button type="button" disabled={!station.url} aria-label={playing ? `إيقاف ${station.name}` : `تجربة ${station.name}`} onClick={() => (playing ? stop() : play(station))} className={`icon-btn !w-10 ${playing ? '!text-gold' : ''}`}>
                  {playing ? <Square className="size-5" /> : <Play className="size-5" />}
                </button>
                <button type="button" aria-label={`حذف ${station.name}`} onClick={() => change(stations.filter(({ id }) => id !== station.id))} className="icon-btn !w-10">
                  <Trash2 className="size-5" />
                </button>
              </div>
              {radio.status === 'failed' && radio.station?.url === station.url && <p role="alert" className="text-sm text-rose">لم تعمل هذه القناة.</p>}
            </li>
          );
        })}
      </ul>
      <button type="button" disabled={stations.length >= STATIONS_LIMIT} onClick={() => change([...stations, { id: crypto.randomUUID(), name: '', country: 'sy', url: '' }])} className="btn btn-quiet w-full">
        <Plus className="size-5" />
        إضافة قناة
      </button>
      <button type="button" disabled={busy} onClick={() => save([])} className="min-h-11 w-full text-sm text-teal underline underline-offset-4">
        إعادة القنوات الأصلية
      </button>
      <SaveBar busy={busy} dirty={dirty && stations.length > 0} error={error} note={dirty ? 'تغييرات لم تُحفظ' : saved ? 'حُفظت القنوات.' : null} />
    </form>
  );
}

/** The sound of each kind of news, for everyone. Choosing one plays it and saves it. */
export function ToneSettings({ engine, tones }: { engine: ChatEngine; tones: Tones }) {
  const [chosen, setChosen] = useState(tones);
  const { busy, error, run } = useAction();
  const choose = (event: ToneEvent, tone: ToneId | null) =>
    run(async () => {
      const before = chosen;
      const next = { ...chosen, [event]: tone };
      setChosen(next);
      ring(tone);
      try {
        await post('tones', next);
      } catch (cause) {
        setChosen(before);
        throw cause;
      }
      engine.poke();
    });
  return (
    <section className="space-y-3 px-2">
      <p className="text-sm leading-relaxed text-soft">تُسمع هذه النغمات عند الجميع، ومن أسكت النغمات عنده لا يسمعها.</p>
      <ul className="space-y-2">
        {(Object.entries(TONE_EVENTS) as [ToneEvent, string][]).map(([event, label]) => (
          <li key={event} className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <span className="flex-1">{label}</span>
              <select value={chosen[event] ?? ''} disabled={busy} onChange={(change) => choose(event, (change.target.value || null) as ToneId | null)} className="field !w-36 !py-2">
                <option value="">بلا صوت</option>
                {(Object.entries(TONES) as [ToneId, { label: string }][]).map(([id, tone]) => <option key={id} value={id}>{tone.label}</option>)}
              </select>
            </label>
            <button type="button" disabled={!chosen[event]} aria-label={`سماع نغمة ${label}`} onClick={() => ring(chosen[event])} className="icon-btn"><Play className="size-5" /></button>
          </li>
        ))}
      </ul>
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}
