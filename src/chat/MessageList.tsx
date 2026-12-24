import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, AtSign, Bot, CheckCheck, Pin, Trash2, X } from 'lucide-react';
import { can } from '../../shared/permissions';
import { canDeleteFrom, canRunRoom, ROLE_LABELS } from '../../shared/rules';
import { calls } from '../../shared/mentions';
import type { Me, Message, Person } from '../../shared/types';
import { colorOf } from '../lib/display';
import type { ChatEngine, Outgoing, SystemNote } from '../lib/engine';
import { ConfirmDialog } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';
import { AwardIcons, PersonName, RoomBadge, TitleBadge, Words } from '../ui/PersonName';
import { Attachment } from './Attachment';
import { isBigEmoji } from './emoji';
import { StickerImage } from './StickerImage';
import { stickerOf } from './stickers';
import { ViewOnce } from './ViewOnce';

const TIME = new Intl.DateTimeFormat('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' });
const DAY = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });

interface Props {
  engine: ChatEngine;
  me: Me;
  messages: Message[];
  outgoing: Outgoing[];
  ready: boolean;
  empty: string;
  /** The room these messages belong to; absent in private. */
  roomId?: string;
  onPin?: (message: Message) => void;
  /** Starts a message that calls someone by name. */
  onMention?: (person: Person) => void;
  /** Leaves out the sender's name and star, which a private conversation already shows in its header. */
  isPrivate?: boolean;
  /** In private: the other side has read what was sent up to this moment. */
  readAt?: string | null;
  /** What the automatic system says in this conversation, if anything. */
  system?: SystemNote | null;
  onPerson: (person: Person) => void;
  /** Someone else's picture was pressed; opens the quick menu beside it. */
  onPicture?: (person: Person, box: DOMRect) => void;
  onSignUp?: () => void;
}

export function MessageList({ engine, me, messages, outgoing, ready, empty, roomId, onPin, onMention, isPrivate, readAt, system, onPerson, onPicture, onSignUp }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [behind, setBehind] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Message | null>(null);

  const toBottom = () => {
    const box = scroller.current;
    if (box) box.scrollTop = box.scrollHeight;
  };

  // Follows new messages only while the reader is at the bottom, or has just sent one.
  const sentCount = outgoing.length;
  const lastSent = useRef(sentCount);
  const newest = messages[messages.length - 1]?.id;
  useLayoutEffect(() => {
    if (sentCount > lastSent.current) pinned.current = true;
    lastSent.current = sentCount;
    if (pinned.current) toBottom();
    else setBehind(true);
  }, [newest, sentCount]);
  useLayoutEffect(() => {
    if (!system) return;
    pinned.current = true;
    toBottom();
  }, [system]);

  // The keyboard, the emoji panel and loading images all change the space; stay at the bottom through them.
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const observer = new ResizeObserver(() => pinned.current && toBottom());
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);

  const known = new Set(messages.map((message) => message.id));
  const all: { message: Message; sending?: Outgoing }[] = [
    ...messages.map((message) => ({ message })),
    ...outgoing.filter((item) => !known.has(item.message.id)).map((sending) => ({ message: sending.message, sending })),
  ];

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        onScroll={({ currentTarget: box }) => {
          pinned.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
          if (pinned.current) setBehind(false);
        }}
        className="h-full overflow-y-auto overscroll-contain"
      >
        <ol className="flex min-h-full flex-col justify-end px-3 py-4 sm:px-5" aria-live="polite">
          {!ready && <Skeleton />}
          {ready && all.length === 0 && (
            <li className="m-auto max-w-64 text-center leading-relaxed text-soft">{empty}</li>
          )}
          {all.map(({ message, sending }, index) => {
            const previous = all[index - 1]?.message;
            const date = new Date(message.createdAt);
            const newDay = !previous || new Date(previous.createdAt).toDateString() !== date.toDateString();
            const mine = message.sender.id === me.id;
            const first =
              newDay ||
              previous.sender.id !== message.sender.id ||
              date.getTime() - new Date(previous.createdAt).getTime() > 5 * 60_000;
            const deletable =
              !sending && (mine || (roomId === undefined ? can(me, 'watch') : canDeleteFrom(me, message.sender, roomId)));
            const pinnable = !sending && onPin && roomId !== undefined && canRunRoom(me, roomId);
            return (
              <li key={message.id}>
                {newDay && <p className="my-3 text-center text-xs text-dim">{DAY.format(date)}</p>}
                <Bubble
                  engine={engine}
                  me={me}
                  message={message}
                  sending={sending}
                  mine={mine}
                  calling={!mine && !isPrivate && message.kind === 'text' && calls(message.body, me.name)}
                  first={first}
                  isPrivate={isPrivate}
                  read={isPrivate && mine && !sending ? readAt != null && message.createdAt <= readAt : null}
                  selected={selected === message.id}
                  onSelect={() => setSelected(selected === message.id ? null : message.id)}
                  onPerson={onPerson}
                  onPicture={mine ? undefined : onPicture}
                  onMention={
                    mine || sending || !onMention
                      ? undefined
                      : () => {
                          setSelected(null);
                          onMention(message.sender);
                        }
                  }
                  onPin={pinnable ? () => onPin(message) : undefined}
                  onDelete={deletable ? () => setDeleting(message) : undefined}
                  onRetry={() => void engine.deliver(message.id)}
                  onDiscard={() => engine.discard(message.id)}
                />
              </li>
            );
          })}
          {system && (
            <li role="status" className="mx-auto mt-3 flex w-full max-w-sm animate-rise items-start gap-2 rounded-xl border border-gold/50 bg-panel ps-3 text-sm">
              <Bot aria-hidden="true" className="mt-2.5 size-5 shrink-0 text-gold" />
              <div className="min-w-0 flex-1 py-2 leading-relaxed">
                <p className="font-bold text-gold">النظام الآلي</p>
                <p className="[overflow-wrap:anywhere]">{system.text}</p>
                {me.role === 'guest' && onSignUp && (
                  <button type="button" onClick={onSignUp} className="min-h-9 text-teal underline underline-offset-4">إنشاء حساب</button>
                )}
              </div>
              <button type="button" onClick={engine.hideSystem} aria-label="إخفاء رسالة النظام" className="icon-btn !size-9"><X className="size-4" /></button>
            </li>
          )}
        </ol>
      </div>
      {behind && (
        <button
          type="button"
          onClick={() => {
            pinned.current = true;
            setBehind(false);
            toBottom();
          }}
          className="btn absolute bottom-3 start-1/2 min-h-10 translate-x-1/2 animate-rise border border-gold/50 bg-panel text-sm text-gold"
        >
          <ArrowDown className="size-4" />
          رسائل جديدة
        </button>
      )}
      {deleting && (
        <ConfirmDialog
          title="حذف الرسالة"
          text={isPrivate ? 'تُحذف الرسالة عندك وعند الطرف الآخر، ولا يمكن استعادتها.' : 'تُحذف الرسالة من الغرفة للجميع، ولا يمكن استعادتها.'}
          action="حذف"
          onConfirm={() => engine.deleteMessage(deleting)}
          onClose={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

interface BubbleProps {
  engine: ChatEngine;
  me: Me;
  message: Message;
  sending?: Outgoing;
  mine: boolean;
  /** The message calls the reader by name. */
  calling: boolean;
  first: boolean;
  isPrivate?: boolean;
  /** null where no receipt is shown. */
  read: boolean | null;
  selected: boolean;
  onSelect: () => void;
  onPerson: (person: Person) => void;
  onPicture?: (person: Person, box: DOMRect) => void;
  onMention?: () => void;
  onPin?: () => void;
  onDelete?: () => void;
  onRetry: () => void;
  onDiscard: () => void;
}

function Bubble({ engine, me, message, sending, mine, calling, first, isPrivate, read, selected, onSelect, onPerson, onPicture, onMention, onPin, onDelete, onRetry, onDiscard }: BubbleProps) {
  const { sender, kind, body } = message;
  const actions = [
    ...(onMention ? [{ icon: AtSign, label: `منشن ${sender.name}`, act: onMention }] : []),
    ...(onPin ? [{ icon: Pin, label: 'تثبيت الرسالة', act: onPin }] : []),
    ...(onDelete ? [{ icon: Trash2, label: 'حذف الرسالة', act: onDelete }] : []),
  ];
  const sticker = kind === 'text' ? stickerOf(body) : undefined;
  const big = sticker !== undefined || (kind === 'text' && isBigEmoji(body));
  const surface = big ? '' : `rounded-2xl px-3 py-1.5 ${mine ? 'bg-teal-deep' : 'bg-panel'} ${first ? (mine ? 'rounded-se-sm' : 'rounded-ss-sm') : ''} ${calling ? 'ring-2 ring-gold' : ''}`;

  return (
    <div className={`group flex ${mine && sender.frame ? 'gap-3.5' : 'gap-2'} ${first ? 'mt-2' : 'mt-0.5'} ${mine ? 'flex-row-reverse' : ''}`}>
      {!isPrivate && (
        <div className="w-8 shrink-0">
          {first && (
            <button
              type="button"
              onClick={(event) => (onPicture ? onPicture(sender, event.currentTarget.getBoundingClientRect()) : onPerson(sender))}
              aria-haspopup={onPicture ? 'menu' : undefined}
              aria-label={onPicture ? `خيارات ${sender.name}` : `ملف ${sender.name}`}
              className="block rounded-lg"
            >
              <LevelStar person={sender} />
            </button>
          )}
        </div>
      )}
      <div className={`flex min-w-0 max-w-[82%] flex-col sm:max-w-[70%] ${mine ? 'items-end' : 'items-start'}`}>
        {first && !isPrivate && (
          <button type="button" title={onMention ? 'اضغط ليُكتب الاسم في رسالتك' : undefined} onClick={() => (onMention ? onMention() : onPerson(sender))} className="mb-0.5 flex max-w-full items-center gap-2 text-sm">
            <PersonName person={sender} className="font-bold" />
            <AwardIcons person={sender} />
            {sender.role !== 'member' && <span className="shrink-0 text-xs text-soft">{ROLE_LABELS[sender.role]}</span>}
            <TitleBadge person={sender} />
            <RoomBadge person={sender} />
          </button>
        )}
        <div className={`flex max-w-full items-center gap-1 ${mine ? 'flex-row-reverse' : ''}`}>
          <div onClick={actions.length > 0 ? onSelect : undefined} className={`min-w-0 max-w-full ${surface} ${sending ? 'opacity-70' : ''}`}>
            {sticker ? (
              <StickerImage sticker={sticker} />
            ) : kind === 'text' ? (
              <p dir="auto" style={{ color: colorOf(sender, sender.textColor) ?? undefined }} className={`whitespace-pre-wrap [overflow-wrap:anywhere] ${big ? 'text-4xl leading-tight' : 'leading-normal'}`}>
                <Words>{body}</Words>
              </p>
            ) : message.viewOnce ? (
              <ViewOnce engine={engine} me={me} message={message} mine={mine} />
            ) : (
              <Attachment kind={kind} mediaId={message.mediaId} localUrl={sending?.localUrl} />
            )}
            <time dateTime={message.createdAt} className={`flex items-center gap-1 text-tiny text-soft ${mine ? 'justify-end' : ''}`}>
              {sending ? (sending.error ? 'لم تُرسل' : 'جارٍ الإرسال…') : TIME.format(new Date(message.createdAt))}
              {read !== null && <CheckCheck role="img" aria-label={read ? 'قُرئت' : 'أُرسلت ولم تُقرأ'} strokeWidth={2.5} className={`size-4 ${read ? 'text-[#53bdeb]' : 'text-dim'}`} />}
            </time>
          </div>
          {actions.length > 0 && (
            <span
              className={`flex shrink-0 focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 focus-within:pointer-events-auto ${
                selected ? 'opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              {actions.map(({ icon: Icon, label, act }) => (
                <button key={label} type="button" onClick={act} aria-label={label} className="icon-btn !size-9">
                  <Icon className="size-4" />
                </button>
              ))}
            </span>
          )}
        </div>
        {sending?.error && (
          <p role="alert" className="mt-1 text-sm text-rose">
            {sending.error}{' '}
            <button type="button" onClick={onRetry} className="underline underline-offset-4">
              إعادة الإرسال
            </button>
            {' · '}
            <button type="button" onClick={onDiscard} className="underline underline-offset-4">
              إلغاء
            </button>
          </p>
        )}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <li role="status" className="space-y-4">
      <span className="sr-only">جارٍ تحميل الرسائل</span>
      {['w-52', 'w-36', 'w-64'].map((width) => (
        <div key={width} className="flex animate-pulse gap-2.5">
          <div className="size-8 rounded-lg bg-panel" />
          <div className={`h-14 rounded-2xl bg-panel ${width}`} />
        </div>
      ))}
    </li>
  );
}
