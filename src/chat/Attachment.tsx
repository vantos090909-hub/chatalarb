import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Pause, Play } from 'lucide-react';
import type { MessageKind } from '../../shared/types';
import { useMediaUrl } from '../lib/media';

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const FAILED = <p className="p-3 text-sm text-rose">تعذّر تحميل الملف.</p>;

interface AudioProps {
  mediaId: string | null;
  localUrl?: string;
  label: string;
  /** Fills its container instead of taking a bubble's width. */
  wide?: boolean;
}

/** Plays a protected sound. It downloads on the first press, not when the message appears. */
export function AudioPlayer({ mediaId, localUrl, label, wide }: AudioProps) {
  const [wanted, setWanted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const remote = useMediaUrl(localUrl ? null : mediaId, wanted);
  const url = localUrl ?? remote.url;
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    // Safari may refuse to start after a download; the button then simply needs a second press.
    if (wanted && url) audio.current?.play().catch(() => setPlaying(false));
  }, [wanted, url]);

  if (remote.failed) return FAILED;
  const loading = wanted && !url;

  return (
    <div className={`flex max-w-full items-center gap-3 ${wide ? '' : 'w-56'}`}>
      <button
        type="button"
        aria-label={playing ? `إيقاف ${label}` : `تشغيل ${label}`}
        disabled={loading}
        onClick={() => {
          if (!wanted) return setWanted(true);
          if (playing) audio.current?.pause();
          else void audio.current?.play();
        }}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-gold text-night"
      >
        {loading ? (
          <LoaderCircle className="size-5 animate-spin" />
        ) : playing ? (
          <Pause className="size-5" fill="currentColor" />
        ) : (
          <Play className="size-5" fill="currentColor" />
        )}
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{label}</span>
        <span dir="ltr" className="mt-1.5 block h-1 overflow-hidden rounded-full bg-night/60">
          <span
            className="block h-full origin-left bg-gold"
            style={{ transform: `scaleX(${length ? Math.min(1, time / length) : 0})` }}
          />
        </span>
      </span>
      <span className="text-xs tabular-nums text-soft">{clock(time || length)}</span>
      {url && (
        <audio
          ref={audio}
          src={url}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setTime(0)}
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          onDurationChange={({ currentTarget: { duration } }) => Number.isFinite(duration) && setLength(duration)}
        />
      )}
    </div>
  );
}

export function PrivateImage({ mediaId, localUrl, alt }: { mediaId: string | null; localUrl?: string; alt: string }) {
  const remote = useMediaUrl(localUrl ? null : mediaId);
  const url = localUrl ?? remote.url;
  if (remote.failed) return FAILED;
  if (!url) return <div className="h-44 w-60 max-w-full animate-pulse rounded-xl bg-raise" />;
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt={alt} className="max-h-80 max-w-full rounded-xl object-contain" />
    </a>
  );
}

function PrivateVideo({ mediaId, localUrl }: { mediaId: string | null; localUrl?: string }) {
  const [wanted, setWanted] = useState(false);
  const remote = useMediaUrl(localUrl ? null : mediaId, wanted);
  const url = localUrl ?? remote.url;
  if (remote.failed) return FAILED;
  if (url) return <video src={url} controls playsInline autoPlay={wanted} className="max-h-80 max-w-full rounded-xl" />;
  return (
    <button
      type="button"
      disabled={wanted}
      onClick={() => setWanted(true)}
      className="flex h-36 w-60 max-w-full flex-col items-center justify-center gap-2 rounded-xl bg-night/60 text-sm"
    >
      {wanted ? <LoaderCircle className="size-7 animate-spin text-gold" /> : <Play className="size-7 text-gold" fill="currentColor" />}
      {wanted ? 'جارٍ التحميل…' : 'تشغيل الفيديو'}
    </button>
  );
}

export function Attachment({ kind, mediaId, localUrl }: { kind: MessageKind; mediaId: string | null; localUrl?: string }) {
  if (kind === 'audio') return <AudioPlayer mediaId={mediaId} localUrl={localUrl} label="رسالة صوتية" />;
  if (kind === 'video') return <PrivateVideo mediaId={mediaId} localUrl={localUrl} />;
  return <PrivateImage mediaId={mediaId} localUrl={localUrl} alt="صورة مرسلة في المحادثة" />;
}
