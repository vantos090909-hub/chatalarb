import { useEffect, useRef, useState } from 'react';
import { CircleCheck, EyeOff, LoaderCircle, X } from 'lucide-react';
import type { Me, Message } from '../../shared/types';
import { errorText, openOnce } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { hush } from '../lib/radio';

const KIND = { image: 'صورة', video: 'فيديو' };

/** A picture or video that opens one time. The sender sees whether it was opened; the receiver opens it here. */
export function ViewOnce({ engine, me, message, mine }: { engine: ChatEngine; me: Me; message: Message; mine: boolean }) {
  const [file, setFile] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kind = message.kind === 'video' ? 'video' : 'image';

  async function open() {
    setBusy(true);
    setError(null);
    try {
      setFile(await openOnce(message.id));
    } catch (cause) {
      setError(errorText(cause));
      engine.poke();
    }
    setBusy(false);
  }

  const seal = <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-dashed border-gold text-sm font-bold text-gold">1</span>;
  return (
    <>
      {mine || message.opened ? (
        <p className="flex items-center gap-2 py-1 text-sm text-soft">
          {message.opened ? <CircleCheck aria-hidden="true" className="size-6 shrink-0 text-teal" /> : seal}
          <span>{KIND[kind]} لمرة واحدة · {message.opened ? 'فُتحت وحُذفت' : 'لم تُفتح بعد'}</span>
        </p>
      ) : (
        <button type="button" disabled={busy} onClick={() => void open()} className="flex min-h-11 items-center gap-2 py-1 text-start text-sm">
          {busy ? <LoaderCircle className="size-7 shrink-0 animate-spin text-gold" /> : seal}
          <span>
            <span className="block font-bold">اضغط لفتح {kind === 'image' ? 'الصورة' : 'الفيديو'}</span>
            <span className="block text-xs text-soft">مرة واحدة فقط، ثم يُحذف نهائياً</span>
          </span>
        </button>
      )}
      {error && <p role="alert" className="text-sm text-rose">{error}</p>}
      {file && (
        <Viewer
          file={file}
          kind={kind}
          mark={`${me.name} · ${me.no}`}
          onClose={() => {
            setFile(null);
            engine.poke();
          }}
        />
      )}
    </>
  );
}

/**
 * Shows the file as pixels only, marked with the viewer's name, and goes black whenever the window loses focus.
 * A browser cannot stop a screenshot or a second phone; this only makes copying harder and traceable.
 */
function Viewer({ file, kind, mark, onClose }: { file: Blob; kind: 'image' | 'video'; mark: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [covered, setCovered] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const box = dialog.current;
    if (box && !box.open) box.showModal();
    const cover = () => setCovered(true);
    const uncover = () => setCovered(false);
    const leave = () => document.hidden && close.current();
    const key = (event: KeyboardEvent) => event.key === 'PrintScreen' && close.current();
    window.addEventListener('blur', cover);
    window.addEventListener('focus', uncover);
    window.addEventListener('keyup', key);
    document.addEventListener('visibilitychange', leave);
    return () => {
      window.removeEventListener('blur', cover);
      window.removeEventListener('focus', uncover);
      window.removeEventListener('keyup', key);
      document.removeEventListener('visibilitychange', leave);
      box?.close();
    };
  }, []);

  useEffect(() => {
    let current = true;
    if (kind === 'video') {
      const created = URL.createObjectURL(file);
      setUrl(created);
      hush(true);
      return () => {
        URL.revokeObjectURL(created);
        hush(false);
      };
    }
    createImageBitmap(file)
      .then((bitmap) => {
        const area = canvas.current;
        const context = area?.getContext('2d');
        if (!current || !area || !context) return bitmap.close();
        area.width = bitmap.width;
        area.height = bitmap.height;
        context.drawImage(bitmap, 0, 0);
        bitmap.close();
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [file, kind]);

  return (
    <dialog
      ref={dialog}
      aria-label={`${KIND[kind]} لمرة واحدة`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onContextMenu={(event) => event.preventDefault()}
      onDragStart={(event) => event.preventDefault()}
      className="m-0 h-dvh max-h-none w-full max-w-none select-none overflow-hidden border-0 bg-black p-0 text-ink [-webkit-touch-callout:none] print:hidden"
    >
      <div className={`relative flex h-full flex-col ${covered ? 'invisible' : ''}`}>
        <header className="flex shrink-0 items-center gap-2 ps-4 pt-[env(safe-area-inset-top)] text-sm text-soft">
          <EyeOff aria-hidden="true" className="size-4 text-gold" />
          <p className="flex-1">حُذف الملف من الشات. بعد الإغلاق لا يُفتح مجدداً.</p>
          <button type="button" onClick={onClose} aria-label="إغلاق وحذف" className="icon-btn"><X className="size-6" /></button>
        </header>
        <div className="grid min-h-0 flex-1 place-items-center">
          {failed ? (
            <p role="alert" className="text-rose">تعذّر عرض الملف.</p>
          ) : kind === 'image' ? (
            <canvas ref={canvas} role="img" aria-label="الصورة" className="pointer-events-none max-h-full max-w-full object-contain" />
          ) : (
            url && (
              <video
                src={url}
                autoPlay
                playsInline
                disablePictureInPicture
                disableRemotePlayback
                controlsList="nodownload nofullscreen noremoteplayback"
                onError={() => setFailed(true)}
                onClick={({ currentTarget: video }) => (video.paused ? void video.play() : video.pause())}
                className="max-h-full max-w-full object-contain"
              />
            )
          )}
        </div>
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 grid grid-cols-2 place-items-center overflow-hidden text-sm font-bold text-white/25">
          {Array.from({ length: 8 }, (_, index) => <span key={index} className="-rotate-[24deg] whitespace-nowrap">{mark}</span>)}
        </div>
      </div>
      {covered && <p className="absolute inset-0 grid place-items-center text-sm text-soft">اضغط هنا للعودة</p>}
    </dialog>
  );
}
