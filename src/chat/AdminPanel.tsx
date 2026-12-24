import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { roomLabel, type Room } from '../../shared/rooms';
import { can, type Ability } from '../../shared/permissions';
import { CONTACT_MAX, isOwner } from '../../shared/rules';
import type { ContactMessage, Me, Person, Report } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import type { ChatEngine, ChatState } from '../lib/engine';
import { findRoom } from '../lib/rooms';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { AppSettings } from './AppSettings';
import { MediaReview } from './MediaReview';
import { News } from './News';
import { OperationsLog } from './OperationsLog';
import { Bans } from './OwnerBans';
import { Members } from './OwnerMembers';
import { Rooms } from './OwnerRooms';
import { BannedTerms, EntryLook, RadioStations, SubscriptionList, ToneSettings } from './OwnerTools';
import { PrivateWatch } from './OwnerWatch';
import { Attachment } from './Attachment';
import { AwardsPanel } from './Awards';
import { PermissionMatrix } from './PermissionMatrix';
import { EmptyNote } from './PersonRow';
import { partsOf } from './RoomCustomize';
import { Name, Words } from '../ui/PersonName';

const WHEN = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

interface Props {
  engine: ChatEngine;
  state: ChatState;
  me: Me;
  room: Room;
  onProfile: (person: Person) => void;
  /** True while a profile is open; the member list reloads when it closes, since points or rank may have changed. */
  paused: boolean;
}

/** The parts of the panel in order, each open to whoever has the ability it needs. */
const SECTIONS = {
  rooms: { label: 'إدارة الغرف', needs: ['rooms'] },
  members: { label: 'الأعضاء والزوار', needs: ['members'] },
  matrix: { label: 'مصفوفة الصلاحيات (أ–ي)', needs: ['policy'] },
  features: { label: 'الميزات', needs: ['policy'] },
  awards: { label: 'التيجان والأوسمة', needs: ['awards'] },
  bans: { label: 'الحظر', needs: ['ban', 'banIp', 'unbanIp'] },
  watch: { label: 'مراقبة الخاص', needs: ['watch'] },
  media: { label: 'الوسائط', needs: ['watch'] },
  reports: { label: 'البلاغات', needs: ['reports'] },
  news: { label: 'إشعار عام', needs: ['broadcast'] },
  contacts: { label: 'رسائل المالك', needs: ['contacts'] },
  subscriptions: { label: 'التأجير والاشتراكات', needs: ['roles', 'rooms'] },
  log: { label: 'سجل التدقيق', needs: ['audit'] },
  terms: { label: 'الروابط والمحظورات', needs: ['terms'] },
  radio: { label: 'الراديو', needs: ['site'] },
  tones: { label: 'النغمات', needs: ['site'] },
  entry: { label: 'شاشة الدخول', needs: ['site'] },
  app: { label: 'اسم التطبيق وأيقونته', needs: [] },
} satisfies Record<string, { label: string; needs: Ability[] }>;
type Section = keyof typeof SECTIONS;

/** Everything about running the chat. The first owner sees every section; others see what their rank and the matrix allow. */
export function AdminPanel({ engine, state, me, room, onProfile, paused }: Props) {
  // Staff who rent a room find it here too, while the matrix lets them change something in it.
  const ownRooms = me.adminOf.some((id) => {
    const rented = findRoom(id);
    return rented && partsOf(me, rented).length > 0;
  });
  const open = (Object.keys(SECTIONS) as Section[]).filter(
    (id) => SECTIONS[id].needs.some((ability) => can(me, ability)) || (id === 'rooms' && ownRooms) || (id === 'app' && isOwner(me.role))
  );
  const [chosen, setChosen] = useState<Section>(state.openReports ? 'reports' : 'rooms');
  // The matrix may close a section while it is on screen.
  const section = open.includes(chosen) ? chosen : open[0];
  const counts: Partial<Record<Section, number>> = { reports: state.openReports, contacts: state.openContacts };
  if (!section) return <EmptyNote>لا صلاحيات مفعّلة لرتبتك الآن. يفعّلها المالك من مصفوفة الصلاحيات.</EmptyNote>;

  return (
    <div className="pb-4">
      {open.length > 1 && (
        <div role="group" aria-label="أقسام الإدارة" className="flex flex-wrap gap-1 px-1 pb-3 pt-1">
          {open.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={section === id}
              onClick={() => setChosen(id)}
              className={`min-h-8 rounded-full border px-2.5 text-sm ${
                section === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'
              }`}
            >
              {SECTIONS[id].label}{counts[id] ? ` (${counts[id]})` : ''}
            </button>
          ))}
        </div>
      )}
      {section === 'reports' && <Reports engine={engine} count={state.openReports} onProfile={onProfile} />}
      {section === 'news' && <News engine={engine} me={me} room={room} latest={state.latestNews?.id ?? null} />}
      {section === 'rooms' && <Rooms engine={engine} me={me} onProfile={onProfile} paused={paused} />}
      {section === 'members' && <Members engine={engine} me={me} room={room} onProfile={onProfile} paused={paused} />}
      {section === 'awards' && <AwardsPanel engine={engine} me={me} paused={paused} />}
      {section === 'bans' && <Bans me={me} onProfile={onProfile} paused={paused} />}
      {section === 'matrix' && <PermissionMatrix key="matrix" engine={engine} groups={['owners', 'admins', 'advisors', 'members', 'guests']} />}
      {section === 'features' && <PermissionMatrix key="features" engine={engine} groups={['features']} />}
      {section === 'watch' && <PrivateWatch engine={engine} onProfile={onProfile} />}
      {section === 'media' && <MediaReview engine={engine} onProfile={onProfile} />}
      {section === 'tones' && <ToneSettings engine={engine} tones={state.tones} />}
      {section === 'subscriptions' && <SubscriptionList onProfile={onProfile} paused={paused} />}
      {section === 'log' && <div className="px-2"><OperationsLog /></div>}
      {section === 'terms' && <BannedTerms />}
      {section === 'contacts' && <ContactInbox engine={engine} count={state.openContacts} onProfile={onProfile} />}
      {section === 'radio' && <RadioStations />}
      {section === 'entry' && <EntryLook />}
      {section === 'app' && <AppSettings />}
    </div>
  );
}

const Heading = ({ children }: { children: ReactNode }) => (
  <h3 className="px-2 py-2 text-sm font-medium text-gold">{children}</h3>
);

function placeOf(report: Report): string {
  const room = findRoom(report.roomId);
  return room ? roomLabel(room) : 'محادثة خاصة';
}

function Reports({ engine, count, onProfile }: { engine: ChatEngine; count: number; onProfile: (person: Person) => void }) {
  const [reports, setReports] = useState<Report[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    try {
      setReports((await get<{ reports: Report[] }>('reports')).reports);
      setFailed(null);
    } catch (cause) {
      setFailed(errorText(cause));
    }
  }, []);
  useEffect(() => void load(), [load, count]);

  return (
    <section>
      <Heading>البلاغات</Heading>
      <ErrorLine>{failed ?? error}</ErrorLine>
      {reports?.length === 0 && <p className="px-2 text-sm text-soft">لا بلاغات مفتوحة.</p>}
      <ul className="space-y-2">
        {reports?.map((report) => (
          <li key={report.id} className="rounded-xl border border-line p-3">
            <p className="leading-relaxed">
              أبلغ <PersonLink person={report.reporter} onOpen={onProfile} /> عن <PersonLink person={report.target} onOpen={onProfile} />
            </p>
            <p className="text-xs text-soft">
              {placeOf(report)} ·{' '}
              {WHEN.format(new Date(report.createdAt))}
            </p>
            {report.reason && <p className="mt-2 [overflow-wrap:anywhere]">{report.reason}</p>}
            <details className="mt-2">
              <summary className="cursor-pointer py-2 text-sm text-teal">الرسائل المرفقة ({report.messages.length})</summary>
              <ol className="space-y-2 rounded-lg bg-night p-3 text-sm">
                {report.messages.map((message) => (
                  <li key={message.id}>
                    <Name className={message.senderId === report.target.id ? 'font-bold text-rose' : 'font-bold text-soft'}>{message.senderName}</Name>
                    {message.kind === 'text' ? (
                      <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]"><Words>{message.body}</Words></p>
                    ) : (
                      <Attachment kind={message.kind} mediaId={message.mediaId} />
                    )}
                  </li>
                ))}
              </ol>
            </details>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post(`reports/${report.id}/close`, {});
                  await load();
                  engine.poke();
                })
              }
              className="btn btn-quiet mt-2 w-full text-sm"
            >
              إغلاق البلاغ
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const PersonLink = ({ person, onOpen }: { person: Person; onOpen: (person: Person) => void }) => (
  <button type="button" onClick={() => onOpen(person)} className="font-bold underline decoration-line underline-offset-4 hover:decoration-gold">
    <Name>{person.name}</Name>
  </button>
);

/** What people wrote through the contact form. The owner answers or closes each one. */
export function ContactInbox({ engine, count, onProfile }: { engine: ChatEngine; count: number; onProfile: (person: Person) => void }) {
  const { data, error, load } = useData<{ contacts: ContactMessage[] }>('contacts', count);
  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  return (
    <>
      {data.contacts.length === 0 && <EmptyNote>لا رسائل بلا رد. ما يكتبه الناس في «اتصل بنا» يصل إلى هنا.</EmptyNote>}
      <ul className="space-y-2">
        {data.contacts.map((contact) => (
          <Contact
            key={contact.id}
            contact={contact}
            onProfile={onProfile}
            onClosed={async () => {
              await load();
              engine.poke();
            }}
          />
        ))}
      </ul>
    </>
  );
}

function Contact({ contact, onProfile, onClosed }: { contact: ContactMessage; onProfile: (person: Person) => void; onClosed: () => Promise<void> }) {
  const [reply, setReply] = useState('');
  const { busy, error, run } = useAction();
  return (
    <li className="rounded-xl border border-line p-3">
      <p>
        <PersonLink person={contact.person} onOpen={onProfile} /> <span className="text-xs text-soft">{WHEN.format(new Date(contact.createdAt))}</span>
      </p>
      <p dir="auto" className="mt-1 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{contact.text}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () => {
            await post(`contacts/${contact.id}/close`, { reply });
            await onClosed();
          });
        }}
        className="mt-2 space-y-2"
      >
        <textarea rows={2} value={reply} maxLength={CONTACT_MAX} aria-label={`الرد على ${contact.person.name}`} placeholder="ردك (اختياري)" onChange={(event) => setReply(event.target.value)} className="field resize-none" />
        <button type="submit" disabled={busy} className="btn btn-quiet w-full text-sm">{reply.trim() ? 'إرسال الرد وإغلاقها' : 'إغلاق بلا رد'}</button>
        <ErrorLine>{error}</ErrorLine>
      </form>
    </li>
  );
}
