import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Award, Megaphone, Search } from 'lucide-react';
import { findRoom, roomLabel } from '../../shared/rooms';
import { ANNOUNCEMENT_HOURS, ANNOUNCEMENT_MAX, canBroadcast, canGiveAwards, canManageMembers, CONTACT_MAX } from '../../shared/rules';
import type { Announcement, ContactMessage, Me, Person, Report } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import type { ChatEngine, ChatState } from '../lib/engine';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { OperationsLog } from './OperationsLog';
import { BannedTerms, EntryLook, RadioStations, SubscriptionList } from './OwnerTools';
import { Attachment } from './Attachment';
import { AwardsPanel } from './Awards';
import { EmptyNote, PersonRow } from './PersonRow';

const WHEN = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

interface Props {
  engine: ChatEngine;
  state: ChatState;
  me: Me;
  onProfile: (person: Person) => void;
  /** True while a profile is open; the member list reloads when it closes, since points or rank may have changed. */
  paused: boolean;
}

type Section = 'reports' | 'awards' | 'contacts' | 'entry' | 'radio' | 'announce' | 'members' | 'subscriptions' | 'log' | 'terms';

/** Reports for all staff, awards and announcements for administrators, and everything else for the owner. */
export function AdminPanel({ engine, state, me, onProfile, paused }: Props) {
  const [section, setSection] = useState<Section>('reports');
  const sections: { id: Section; label: string; icon?: typeof Award }[] = [
    { id: 'reports', label: state.openReports ? `البلاغات (${state.openReports})` : 'البلاغات' },
    ...(canGiveAwards(me.role) ? [{ id: 'awards' as const, label: 'التيجان والأوسمة', icon: Award }] : []),
    ...(canBroadcast(me.role) ? [{ id: 'announce' as const, label: 'إشعار عام' }] : []),
    ...(canManageMembers(me.role)
      ? [
          { id: 'contacts' as const, label: state.openContacts ? `رسائل المالك (${state.openContacts})` : 'رسائل المالك' },
          { id: 'members' as const, label: 'الأعضاء والنقاط' },
          { id: 'subscriptions' as const, label: 'التأجير والاشتراكات' },
          { id: 'log' as const, label: 'السجل' },
          { id: 'terms' as const, label: 'المحظورات' },
          { id: 'radio' as const, label: 'الراديو' },
          { id: 'entry' as const, label: 'شاشة الدخول' },
        ]
      : []),
  ];

  return (
    <div className="pb-4">
      {sections.length > 1 && (
        <div role="group" aria-label="أقسام الإدارة" className="flex flex-wrap gap-1 px-1 pb-3 pt-1">
          {sections.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={section === id}
              onClick={() => setSection(id)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm ${
                section === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'
              }`}
            >
              {Icon && <Icon aria-hidden="true" className="size-4" />}
              {label}
            </button>
          ))}
        </div>
      )}
      {section === 'reports' && <Reports engine={engine} count={state.openReports} onProfile={onProfile} />}
      {section === 'awards' && <AwardsPanel engine={engine} me={me} paused={paused} />}
      {section === 'announce' && <Announce engine={engine} current={state.announcement} />}
      {section === 'members' && <Members onProfile={onProfile} paused={paused} />}
      {section === 'subscriptions' && <SubscriptionList onProfile={onProfile} paused={paused} />}
      {section === 'log' && <div className="px-2"><OperationsLog /></div>}
      {section === 'terms' && <BannedTerms />}
      {section === 'contacts' && <ContactInbox engine={engine} count={state.openContacts} onProfile={onProfile} />}
      {section === 'radio' && <RadioStations />}
      {section === 'entry' && <EntryLook />}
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
                    <bdi className={message.senderId === report.target.id ? 'font-bold text-rose' : 'font-bold text-soft'}>{message.senderName}</bdi>
                    {message.kind === 'text' ? (
                      <p dir="auto" className="whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>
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
    <bdi>{person.name}</bdi>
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

function Announce({ engine, current }: { engine: ChatEngine; current: Announcement | null }) {
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await post('announcements', { text });
      setText('');
      engine.poke();
    });
  }

  return (
    <section>
      <Heading>إشعار عام</Heading>
      <form onSubmit={submit} className="space-y-2 px-2">
        <label className="flex flex-col gap-1.5 text-sm leading-relaxed text-soft">
          يظهر أعلى الشاشة عند الجميع {ANNOUNCEMENT_HOURS} ساعة أو حتى تسحبه، ويبقى في الأخبار.
          <textarea rows={2} required value={text} maxLength={ANNOUNCEMENT_MAX} onChange={(e) => setText(e.target.value)} className="field resize-none" />
        </label>
        <ErrorLine>{error}</ErrorLine>
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !text.trim()} className="btn btn-main flex-1">
            <Megaphone className="size-5" />
            نشر الإشعار
          </button>
          {current && (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post('announcements/withdraw', {});
                  engine.poke();
                })
              }
              className="btn btn-quiet"
            >
              سحب الحالي
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

function Members({ onProfile, paused }: { onProfile: (person: Person) => void; paused: boolean }) {
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (paused) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const found = await get<{ people: Person[] }>(`members?q=${encodeURIComponent(search)}`);
        if (current) setPeople(found.people);
        if (current) setError(null);
      } catch (cause) {
        if (current) setError(errorText(cause));
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search, paused]);

  return (
    <section>
      <Heading>الأعضاء والنقاط</Heading>
      <p className="px-2 pb-2 text-sm leading-relaxed text-soft">افتح ملف العضو لتعديل نقاطه أو رتبته.</p>
      <div className="relative mb-2">
        <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن عضو" aria-label="بحث عن عضو" className="field !ps-9" />
      </div>
      <ErrorLine>{error}</ErrorLine>
      {people?.length === 0 && <EmptyNote>لا عضو بهذا الاسم.</EmptyNote>}
      <ul>{people?.map((person) => <PersonRow key={person.id} person={person} onOpen={onProfile} />)}</ul>
    </section>
  );
}
