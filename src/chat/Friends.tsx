import { useCallback, useEffect, useState } from 'react';
import { Check, MessageCircle, X } from 'lucide-react';
import { roomLabel } from '../../shared/rooms';
import type { ActiveFriend, FriendsResponse, Person } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { findRoom } from '../lib/rooms';
import { ErrorLine, useAction } from '../ui/Dialog';
import { EmptyNote, PersonRow } from './PersonRow';

interface FriendsProps {
  requestsOnly?: boolean;
  requests: number;
  /** Friends online now, kept current by the engine between reloads of the full list. */
  active: ActiveFriend[];
  engine: ChatEngine;
  onPeer: (person: Person) => void;
  onProfile: (person: Person) => void;
}

/** The whole friends list, or only the requests waiting on either side. */
export function Friends({ requestsOnly, requests, active, engine, onPeer, onProfile }: FriendsProps) {
  const [data, setData] = useState<FriendsResponse | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const load = useCallback(async () => {
    try {
      setData(await get<FriendsResponse>('friends'));
      setFailed(null);
    } catch (cause) {
      setFailed(errorText(cause));
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => !document.hidden && void load(), 30_000);
    return () => clearInterval(timer);
  }, [load, requests, active.length]);

  const change = (person: Person, action: 'add' | 'remove') =>
    run(async () => {
      await post('friends', { person: person.id, action });
      await load();
      engine.poke();
    });

  if (!data) return failed ? <ErrorLine>{failed}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  const { friends, received, sent } = data;
  const rooms = new Map(active.map(({ person, roomId }) => [person.id, roomId]));
  const list = (title: string, people: Person[], online: boolean) =>
    people.length > 0 && (
      <section className="mb-3">
        <h3 className="px-2 py-2 text-sm font-medium text-gold">
          {title} ({people.length})
        </h3>
        <ul>
          {people.map((person) => {
            const room = findRoom(rooms.get(person.id));
            return (
              <PersonRow
                key={person.id}
                person={{ ...person, online }}
                detail={online ? `${person.away ? 'بعيد مؤقتاً' : 'متصل الآن'}${room ? ` · في ${roomLabel(room)}` : ''}` : 'غير متصل'}
                onOpen={onProfile}
              >
                <button type="button" onClick={() => onPeer(person)} aria-label={`مراسلة ${person.name}`} className="icon-btn">
                  <MessageCircle className="size-5" />
                </button>
              </PersonRow>
            );
          })}
        </ul>
      </section>
    );

  return (
    <>
      <ErrorLine>{error}</ErrorLine>
      {received.length > 0 && (
        <section className="mb-3">
          <h3 className="px-2 py-2 text-sm font-medium text-gold">طلبات الصداقة</h3>
          <ul>
            {received.map((person) => (
              <PersonRow key={person.id} person={person} onOpen={onProfile}>
                <button type="button" disabled={busy} onClick={() => change(person, 'add')} aria-label={`قبول ${person.name}`} className="icon-btn !text-teal">
                  <Check className="size-5" />
                </button>
                <button type="button" disabled={busy} onClick={() => change(person, 'remove')} aria-label={`رفض ${person.name}`} className="icon-btn">
                  <X className="size-5" />
                </button>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}
      {requestsOnly && received.length === 0 && <EmptyNote>لا طلبات صداقة جديدة.</EmptyNote>}
      {!requestsOnly && (
        <>
          {friends.length === 0 && received.length === 0 && (
            <EmptyNote>لا أصدقاء بعد. اختر «إضافة أصدقاء» من القائمة ≡ في أعلى يمين الشاشة.</EmptyNote>
          )}
          {list('متصلون الآن', friends.filter(({ id }) => rooms.has(id)), true)}
          {list('غير متصلين', friends.filter(({ id }) => !rooms.has(id)), false)}
        </>
      )}
      {sent.length > 0 && (
        <section className="mt-3">
          <h3 className="px-2 py-2 text-sm font-medium text-gold">بانتظار الرد</h3>
          <ul>
            {sent.map((person) => (
              <PersonRow key={person.id} person={person} onOpen={onProfile}>
                <button type="button" disabled={busy} onClick={() => change(person, 'remove')} className="px-2 text-sm text-soft underline underline-offset-4">
                  إلغاء
                </button>
              </PersonRow>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
