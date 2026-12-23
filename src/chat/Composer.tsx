import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ImagePlus, Mic, SendHorizontal, Smile, Trash2, Video } from 'lucide-react';
import { MEDIA_TYPES, TEXT_MAX } from '../../shared/rules';
import { foldArabic } from '../../shared/rooms';
import type { MessageKind, Person } from '../../shared/types';
import { errorText } from '../lib/api';
import type { Returned } from '../lib/engine';
import { hush } from '../lib/radio';
import { checkFile, prepareImage, RECORDING_MAX_SECONDS, startRecording, type Recording } from '../lib/media';
import { LevelStar } from '../ui/LevelStar';
import { EmojiPicker } from './EmojiPicker';

interface Props {
  placeholder: string;
  onText: (text: string) => void;
  /** A refused text on its way back here, to be corrected. */
  returned?: Returned | null;
  onReturned: () => void;
  /** People who can be called by name with @. */
  people?: Person[];
  /** A name to call, chosen on a message. A new key adds it again. */
  mention?: { key: number; name: string } | null;
  /** The far end of the row: the radio in rooms. */
  end?: ReactNode;
  /** What may be sent besides text and emoji. */
  media?: {
    attach: ('image' | 'video')[];
    voice: boolean;
    onFile: (file: Blob, kind: Exclude<MessageKind, 'text'>) => void;
    /** Keeps the picture and video buttons in place but explains instead of opening files. */
    onLocked?: () => void;
  };
}

const ATTACH = {
  image: { icon: ImagePlus, label: 'إرسال صورة' },
  video: { icon: Video, label: 'إرسال فيديو' },
};

/** The unfinished @name just before the caret. */
const CALL = /(?:^|\s)@([^\s@]*(?: [^\s@]+)?)$/u;
const CALLS_SHOWN = 4;

export function Composer({ placeholder, onText, returned, onReturned, people, mention, end, media }: Props) {
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const box = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState(0);

  useEffect(() => {
    if (!returned) return;
    setDraft((current) => (current ? `${returned.text}\n${current}` : returned.text).slice(0, TEXT_MAX));
    setError(returned.error);
    onReturned();
    box.current?.focus();
  }, [returned?.key]);

  const mentionKey = mention?.key;
  const lastMention = useRef(mentionKey);
  useEffect(() => {
    if (!mention || mentionKey === lastMention.current) return;
    lastMention.current = mentionKey;
    setDraft((current) => `${current}${current && !/\s$/.test(current) ? ' ' : ''}@${mention.name} `.slice(0, TEXT_MAX));
    box.current?.focus();
  }, [mentionKey]);

  const typed = people && CALL.exec(draft.slice(0, caret))?.[1];
  const matches =
    typed === undefined ? [] : people!.filter(({ name }) => foldArabic(name).startsWith(foldArabic(typed)) && name !== typed.trim()).slice(0, CALLS_SHOWN);

  function call(name: string) {
    const start = caret - typed!.length;
    const next = `${draft.slice(0, start)}${name} ${draft.slice(caret)}`;
    if (next.length > TEXT_MAX) return;
    setDraft(next);
    const after = start + name.length + 1;
    setCaret(after);
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(after, after);
    });
  }

  useEffect(() => {
    const area = box.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${Math.min(area.scrollHeight + 2, 132)}px`;
  }, [draft, recording]);

  const writing = draft.trim() !== '';

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const text = draft.trim();
    if (!text) return;
    onText(text);
    setDraft('');
    setError(null);
  }

  function insert(emoji: string) {
    const area = box.current;
    const start = area?.selectionStart ?? draft.length;
    const end = area?.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + emoji + draft.slice(end);
    if (next.length > TEXT_MAX) return;
    setDraft(next);
    // Moves the caret past the emoji without focusing, so the phone keyboard stays closed.
    requestAnimationFrame(() => area?.setSelectionRange(start + emoji.length, start + emoji.length));
  }

  async function attach(file: File | undefined) {
    if (!file || !media) return;
    setError(null);
    try {
      const ready = file.type.startsWith('image/') ? await prepareImage(file) : file;
      media.onFile(ready, checkFile(ready));
    } catch (cause) {
      setError(errorText(cause));
    }
  }

  return (
    <div className="relative shrink-0 border-t border-line bg-deep">
      {matches.length > 0 && (
        <ul aria-label="منشن" className="flex gap-1 overflow-x-auto border-b border-line px-2 py-1.5 [scrollbar-width:none]">
          {matches.map((person) => (
            <li key={person.id} className="shrink-0">
              {/* Keeps the focus, and so the phone keyboard, in the writing box. */}
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => call(person.name)} className="flex min-h-9 items-center gap-1.5 rounded-full bg-raise pe-3 ps-1.5 text-sm">
                <LevelStar person={person} className="size-6" />
                <bdi className="max-w-32 truncate">{person.name}</bdi>
              </button>
            </li>
          ))}
        </ul>
      )}
      {emojiOpen && !recording && <EmojiPicker onPick={insert} />}
      {error && (
        <p role="alert" className="px-4 pt-2 text-sm text-rose">
          {error}
        </p>
      )}
      <div className="p-2">
        {recording && media ? (
          <Recorder
            onClose={() => setRecording(false)}
            onError={setError}
            onDone={(audio) => media.onFile(audio, 'audio')}
          />
        ) : (
          <form onSubmit={submit} className="flex items-end gap-0.5 sm:gap-1.5">
            <button type="submit" aria-label="إرسال" disabled={!writing} className="btn btn-main !size-11 shrink-0 !rounded-full !p-0">
              <SendHorizontal className="size-5 -scale-x-100" />
            </button>
            <button
              type="button"
              aria-label="إيموجي"
              aria-expanded={emojiOpen}
              onClick={() => {
                if (!emojiOpen) box.current?.blur();
                setEmojiOpen(!emojiOpen);
              }}
              className={`icon-btn !w-9 sm:!w-10 ${emojiOpen ? '!text-gold' : ''}`}
            >
              <Smile className="size-6" />
            </button>
            {/* These give their place to the text while it is being written. */}
            {!writing &&
              media?.attach.map((kind) => {
                const { icon: Icon, label } = ATTACH[kind];
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-label={label}
                    onClick={() => {
                      if (media.onLocked) return media.onLocked();
                      const input = picker.current;
                      if (!input) return;
                      input.accept = MEDIA_TYPES[kind].join(',');
                      input.click();
                    }}
                    className="icon-btn !w-9 sm:!w-10"
                  >
                    <Icon className="size-6" />
                  </button>
                );
              })}
            {!writing && media?.voice && (
              <button
                type="button"
                aria-label="تسجيل رسالة صوتية"
                onClick={() => {
                  setError(null);
                  setRecording(true);
                }}
                className="icon-btn !w-9 sm:!w-10"
              >
                <Mic className="size-6" />
              </button>
            )}
            <textarea
              ref={box}
              rows={1}
              value={draft}
              maxLength={TEXT_MAX}
              dir="auto"
              enterKeyHint="send"
              placeholder={placeholder}
              aria-label="نص الرسالة"
              onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
                setCaret(event.target.selectionStart);
              }}
              onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
              onKeyDown={(event) => {
                // isComposing: Enter then confirms a keyboard suggestion.
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
              }}
              className="field min-h-11 min-w-0 flex-1 resize-none !rounded-2xl"
            />
            {end}
            <input
              ref={picker}
              type="file"
              hidden
              onChange={(event) => {
                void attach(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </form>
        )}
      </div>
    </div>
  );
}

function Recorder({ onDone, onClose, onError }: { onDone: (audio: Blob) => void; onClose: () => void; onError: (text: string) => void }) {
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const recorder = useRef<Recording | null>(null);
  const handlers = useRef({ onDone, onClose, onError });
  handlers.current = { onDone, onClose, onError };

  useEffect(() => {
    let current = true;
    hush(true);
    startRecording()
      .then((next) => {
        if (!current) return next.cancel();
        recorder.current = next;
        setStarted(true);
      })
      .catch((cause) => {
        if (!current) return;
        handlers.current.onError(errorText(cause));
        handlers.current.onClose();
      });
    return () => {
      current = false;
      hush(false);
      recorder.current?.cancel();
      recorder.current = null;
    };
  }, []);

  async function finish() {
    const active = recorder.current;
    if (!active) return;
    recorder.current = null;
    const audio = await active.finish();
    if (audio.size > 0) handlers.current.onDone(audio);
    handlers.current.onClose();
  }

  useEffect(() => {
    if (!started) return;
    if (seconds >= RECORDING_MAX_SECONDS) {
      void finish();
      return;
    }
    const timer = setTimeout(() => setSeconds(seconds + 1), 1000);
    return () => clearTimeout(timer);
  }, [started, seconds]);

  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="إلغاء التسجيل" onClick={onClose} className="icon-btn">
        <Trash2 className="size-5" />
      </button>
      <p role="status" className="flex flex-1 items-center gap-3">
        <span className={`size-3 rounded-full bg-rose ${started ? 'animate-pulse' : 'opacity-40'}`} />
        {started ? 'جارٍ التسجيل' : 'بانتظار إذن الميكروفون…'}
        {started && (
          <span aria-hidden="true" className="ms-auto tabular-nums text-soft">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </span>
        )}
      </p>
      <button type="button" aria-label="إرسال التسجيل" disabled={!started} onClick={() => void finish()} className="btn btn-main !size-11 !rounded-full !p-0">
        <SendHorizontal className="size-5 -scale-x-100" />
      </button>
    </div>
  );
}
