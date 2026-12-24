import { useState } from 'react';
import { ArrowRight, Ban, EllipsisVertical, Flag, ImageOff, Trash2, UserRound, X } from 'lucide-react';
import { can } from '../../shared/permissions';
import { ROLE_LABELS } from '../../shared/rules';
import type { DmBlock, Me, MediaBlock, Person } from '../../shared/types';
import { post } from '../lib/api';
import { display } from '../lib/display';
import type { ChatEngine, ChatState } from '../lib/engine';
import { lockedText, sendable } from '../lib/sending';
import { ConfirmDialog, useAction } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';
import { AwardIcons, Name, PersonName, RoomBadge, TitleBadge } from '../ui/PersonName';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { presenceText } from './Directory';
import { ReportDialog } from './ReportDialog';

const BLOCKED: Record<Exclude<DmBlock, null>, string> = {
  ignoredByMe: 'أنت تتجاهل هذا الشخص، فلا تصل الرسائل بينكما.',
  closedByMe: 'الخاص مغلق عندك، فلا ترسل ولا تستقبل رسائل خاصة.',
  unavailable: 'هذا الشخص لا يستقبل رسائل خاصة الآن.',
  notAllowed: 'الكتابة في الخاص متوقفة لرتبتك الآن.',
};

function mediaNote(block: MediaBlock): string | null {
  if (block === 'guest') return 'هذا الزائر لا يستقبل الصور والفيديو. الكتابة والصوت فقط.';
  if (block === 'disabledByMe') return 'عطّلت الوسائط في الخاص. الكتابة فقط.';
  if (block === 'disabledByThem') return 'الطرف الآخر عطّل الوسائط. الكتابة فقط.';
  return null;
}

interface Props {
  engine: ChatEngine;
  state: ChatState;
  me: Me;
  person: Person;
  onBack: () => void;
  onProfile: (person: Person) => void;
  onSignUp: () => void;
  /** The request to talk became an ordinary conversation. */
  onAccepted: () => void;
}

export function Conversation({ engine, state, me, person: opened, onBack, onProfile, onSignUp, onAccepted }: Props) {
  const { thread } = state;
  const person = thread?.person ?? opened;
  const [menuOpen, setMenuOpen] = useState(false);
  const [asking, setAsking] = useState<'clear' | 'ignore' | 'report' | null>(null);
  const { busy, error, run } = useAction();

  const actions = [
    { icon: UserRound, label: 'الملف الشخصي', act: () => onProfile(person) },
    {
      icon: X,
      label: 'إغلاق المحادثة',
      act: () =>
        run(async () => {
          await post('threads/close', { person: person.id });
          onBack();
          engine.poke();
        }),
    },
    {
      icon: ImageOff,
      label: me.blockMedia ? 'السماح بالوسائط في الخاص' : 'تعطيل الوسائط في الخاص',
      act: () => run(() => engine.saveSettings({ blockMedia: !me.blockMedia })),
    },
    { icon: Flag, label: 'إبلاغ عن إساءة', act: () => setAsking('report') },
    { icon: Ban, label: 'تجاهل المستخدم', act: () => setAsking('ignore'), danger: true },
    { icon: Trash2, label: 'حذف الرسائل عند الطرفين', act: () => setAsking('clear'), danger: true },
  ];

  const answer = (accept: boolean) =>
    run(async () => {
      await post('threads/answer', { person: person.id, accept });
      if (accept) onAccepted();
      else onBack();
      engine.reload();
    });

  const note = thread && mediaNote(thread.mediaBlock);
  const { shown, allowed } = sendable(me, 'private');
  // What the other side turned off has no button at all.
  const open = (kind: (typeof shown)[number]) => thread !== null && (thread.mediaBlock === null || (thread.mediaBlock === 'guest' && kind === 'audio'));

  return (
    <section aria-label={`محادثة خاصة مع ${person.name}`} className="flex h-full min-h-0 flex-col">
      <header className="relative flex items-center gap-2 border-b border-line bg-deep px-2 py-1">
        <button type="button" onClick={onBack} aria-label="رجوع إلى المحادثات" className="icon-btn">
          <ArrowRight className="size-5" />
        </button>
        <button type="button" onClick={() => onProfile(person)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-start">
          <LevelStar person={person} online={person.online} className="size-8" />
          <span className="min-w-0">
            <span className="flex min-w-0 items-center gap-1.5">
              <PersonName person={person} className="font-bold" />
              <AwardIcons person={person} />
            </span>
            <span className="flex items-center gap-2 text-xs text-soft">
              <span className="truncate">
                {ROLE_LABELS[person.role]} · {presenceText(person)}
              </span>
              <TitleBadge person={person} />
              <RoomBadge person={person} />
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-expanded={menuOpen}
          aria-label="خيارات المحادثة"
          className="icon-btn"
        >
          <EllipsisVertical className="size-5" />
        </button>
        {menuOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
            <ul
              onKeyDown={(event) => event.key === 'Escape' && setMenuOpen(false)}
              className="absolute end-2 top-full z-20 mt-1 w-64 animate-rise rounded-xl border border-line bg-raise p-1 shadow-xl shadow-night"
            >
              {actions.map(({ icon: Icon, label, act, danger }) => (
                <li key={label}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setMenuOpen(false);
                      void act();
                    }}
                    className={`flex min-h-9 w-full items-center gap-3 rounded-lg px-3 text-start hover:bg-panel ${danger ? 'text-rose' : ''}`}
                  >
                    <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </header>

      {error && <p role="alert" className="px-4 py-2 text-sm text-rose">{error}</p>}

      <MessageList
        engine={engine}
        me={me}
        messages={thread?.messages ?? []}
        outgoing={state.outgoing.filter((item) => item.message.recipientId === opened.id)}
        ready={thread !== null}
        empty="لا رسائل بينكما بعد. محادثة لكما وحدكما، ويمكن لمالك الموقع مراجعتها لمنع الإساءة."
        isPrivate
        readAt={thread?.readAt}
        system={state.system?.peerId === opened.id ? state.system : null}
        onPerson={onProfile}
        onSignUp={onSignUp}
      />

      {thread?.block ? (
        <div className="border-t border-line bg-deep p-4 text-sm text-soft">
          <p>{thread.block === 'notAllowed' && me.role === 'guest' ? display().guestMessage : BLOCKED[thread.block]}</p>
          {thread.block === 'closedByMe' && (
            <button type="button" disabled={busy} onClick={() => run(() => engine.saveSettings({ dmClosed: false }))} className="btn btn-quiet mt-3 w-full">
              فتح الخاص
            </button>
          )}
          {thread.block === 'ignoredByMe' && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post('ignored', { person: person.id, on: false });
                  engine.reload();
                })
              }
              className="btn btn-quiet mt-3 w-full"
            >
              إلغاء التجاهل
            </button>
          )}
        </div>
      ) : thread?.request ? (
        <div className="border-t border-line bg-deep p-4">
          <p className="leading-relaxed">
            <Name className="font-bold">{person.name}</Name> يريد التحدث معك.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={busy} onClick={() => answer(true)} className="btn btn-main flex-1">قبول</button>
            <button type="button" disabled={busy} onClick={() => answer(false)} className="btn btn-quiet flex-1">رفض</button>
          </div>
        </div>
      ) : (
        <>
          {thread?.awaiting && thread.messages.length > 0 && (
            <p role="status" className="bg-deep px-4 pt-2 text-xs text-soft">وصل طلبك للتحدث، وهو بانتظار القبول.</p>
          )}
          {note && <p className="bg-deep px-4 pt-2 text-xs text-soft">{note}</p>}
          <Composer
            key={opened.id}
            placeholder="رسالة خاصة"
            onText={(text) => engine.send(opened.id, { text })}
            returned={state.returned?.peerId === opened.id ? state.returned : null}
            onReturned={engine.takeReturned}
            media={{
              shown: shown.filter(open),
              allowed: allowed.filter(open),
              once: can(me, 'viewOnce'),
              onLocked: () => engine.tell(opened.id, lockedText(me, 'private')),
              onFile: (file, kind, once) => engine.send(opened.id, { file, kind, once }),
            }}
          />
        </>
      )}

      {asking === 'clear' && (
        <ConfirmDialog
          title="حذف المحادثة"
          text={`تُحذف كل الرسائل والملفات بينك وبين ${person.name} عندكما معاً، ولا يمكن استعادتها.`}
          action="حذف عند الطرفين"
          onConfirm={async () => {
            await post('threads/clear', { person: person.id });
            engine.reload();
          }}
          onClose={() => setAsking(null)}
        />
      )}
      {asking === 'report' && <ReportDialog person={person} onClose={() => setAsking(null)} />}
      {asking === 'ignore' && <IgnoreDialog engine={engine} person={person} onClose={() => setAsking(null)} onDone={onBack} />}
    </section>
  );
}

export function IgnoreDialog({ engine, person, onClose, onDone }: { engine: ChatEngine; person: Person; onClose: () => void; onDone?: () => void }) {
  return (
    <ConfirmDialog
      title="تجاهل المستخدم"
      text={`تختفي رسائل ${person.name} من الغرف عندك، ولا يستطيع مراسلتك، ويُزال من أصدقائك. لا يصله إشعار بذلك، ويمكنك التراجع من الإعدادات.`}
      action="تجاهل"
      onConfirm={async () => {
        await post('ignored', { person: person.id, on: true });
        engine.reload();
        onDone?.();
      }}
      onClose={onClose}
    />
  );
}

