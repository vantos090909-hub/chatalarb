import { useEffect, useRef, useState } from 'react';
import { Download, Image as ImageIcon, LoaderCircle, Pause, Play } from 'lucide-react';
import type { MessageKind } from '../../shared/types';
import { download, useMediaUrl } from '../lib/media';
import { useAction } from '../ui/Dialog';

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

/** Saves a file with one press. */
function DownloadButton({ mediaId, label }: { mediaId: string; label: string }) {
  const { busy, error, run } = useAction();
  return (
    <button
      type="button"
      disabled={busy}
      title={error ?? label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        void run(() => download(mediaId));
      }}
      className={`grid size-9 shrink-0 place-items-center rounded-full hover:bg-night/40 ${error ? 'text-rose' : 'text-gold'}`}
    >
      {busy ? <LoaderCircle className="size-5 animate-spin" /> : <Download className="size-5" />}
    </button>
  );
}

/** A picture; pressing it downloads it. */
export function PrivateImage({ mediaId, localUrl, alt, waits }: { mediaId: string | null; localUrl?: string; alt: string; waits?: boolean }) {
  const [wanted, setWanted] = useState(!waits);
  const remote = useMediaUrl(localUrl ? null : mediaId, wanted);
  const { busy, error, run } = useAction();
  const url = localUrl ?? remote.url;
  if (remote.failed) return FAILED;
  if (!wanted) return <Closed icon={ImageIcon} label="عرض الصورة" onOpen={() => setWanted(true)} />;
  if (!url) return <div className="h-44 w-60 max-w-full animate-pulse rounded-xl bg-raise" />;
  const picture = <img src={url} alt={alt} className="max-h-80 max-w-full rounded-xl object-contain" />;
  if (!mediaId) return picture;
  return (
    <>
      <button type="button" title="اضغط لتنزيل الصورة" aria-label={`تنزيل: ${alt}`} disabled={busy} onClick={() => run(() => download(mediaId))} className="relative block max-w-full rounded-xl">
        {picture}
        <span aria-hidden="true" className="absolute bottom-1.5 end-1.5 grid size-7 place-items-center rounded-full bg-night/70 text-gold">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
        </span>
      </button>
      {error && <p role="alert" className="text-xs text-rose">{error}</p>}
    </>
  );
}

/** Stands in for a file until it is asked for. */
function Closed({ icon: Icon, label, busy, onOpen }: { icon: typeof Play; label: string; busy?: boolean; onOpen: () => void }) {
  return (
    <button type="button" disabled={busy} onClick={onOpen} className="flex h-28 w-60 max-w-full flex-col items-center justify-center gap-2 rounded-xl bg-night/60 text-sm">
      {busy ? <LoaderCircle className="size-7 animate-spin text-gold" /> : <Icon className="size-7 text-gold" />}
      {busy ? 'جارٍ التحميل…' : label}
    </button>
  );
}

function PrivateVideo({ mediaId, localUrl }: { mediaId: string | null; localUrl?: string }) {
  const [wanted, setWanted] = useState(false);
  const remote = useMediaUrl(localUrl ? null : mediaId, wanted);
  const url = localUrl ?? remote.url;
  if (remote.failed) return FAILED;
  return (
    <div>
      {url ? (
        <video src={url} controls playsInline autoPlay={wanted} className="max-h-80 max-w-full rounded-xl" />
      ) : (
        <Closed icon={Play} label="تشغيل الفيديو" busy={wanted} onOpen={() => setWanted(true)} />
      )}
      {mediaId && <DownloadButton mediaId={mediaId} label="تنزيل الفيديو" />}
    </div>
  );
}

interface AttachmentProps {
  kind: MessageKind;
  mediaId: string | null;
  localUrl?: string;
  /** Loads a picture only when asked, for long lists. */
  waits?: boolean;
}

/** A file in a conversation. Pictures download with a press; recordings and videos have a button for it. */
export function Attachment({ kind, mediaId, localUrl, waits }: AttachmentProps) {
  if (kind === 'video') return <PrivateVideo mediaId={mediaId} localUrl={localUrl} />;
  if (kind === 'image') return <PrivateImage mediaId={mediaId} localUrl={localUrl} alt="صورة مرسلة في المحادثة" waits={waits} />;
  return (
    <div className="flex max-w-full items-center gap-1">
      <div className="min-w-0"><AudioPlayer mediaId={mediaId} localUrl={localUrl} label="رسالة صوتية" /></div>
      {mediaId && <DownloadButton mediaId={mediaId} label="تنزيل الرسالة الصوتية" />}
    </div>
  );
}
