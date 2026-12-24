import { useState, type FormEvent } from 'react';
import { Megaphone, Trash2 } from 'lucide-react';
import { ANNOUNCEMENT_MAX, canAnnounceIn, canRemoveNews } from '../../shared/rules';
import { can } from '../../shared/permissions';
import { roomLabel, type Room } from '../../shared/rooms';
import type { Announcement, Audience, Me } from '../../shared/types';
import { post } from '../lib/api';
import { momentText } from '../lib/dates';
import type { ChatEngine } from '../lib/engine';
import { findRoom } from '../lib/rooms';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { Name, Words } from '../ui/PersonName';
import { EmptyNote } from './PersonRow';

const AUDIENCES: Record<Audience, string> = { all: 'للجميع', guests: 'للزوار', members: 'للأعضاء', tenants: 'للمستأجرين' };

interface Props {
  engine: ChatEngine;
  me: Me;
  room: Room;
  /** The newest unread notice; the list loads again when it changes. */
  latest: string | null;
}

/** Public notices from the owner, the administration and this room's tenant. Loading the list marks it as read. */
export function News({ engine, me, room, latest }: Props) {
  const [version, setVersion] = useState(0);
  // Falls back to null after reading, which must not load the list again.
  const [seen, setSeen] = useState(latest);
  if (latest && latest !== seen) setSeen(latest);
  const { data, error } = useData<{ news: Announcement[] }>(`news?room=${room.id}`, `${seen}-${version}`);
  const action = useAction();
  const changed = () => {
    setVersion((value) => value + 1);
    engine.poke();
  };

  return (
    <>
      <Compose key={room.id} me={me} room={room} onSent={changed} />
      <ErrorLine>{error ?? action.error}</ErrorLine>
      {!data && !error && <EmptyNote>جارٍ التحميل…</EmptyNote>}
      {data?.news.length === 0 && <EmptyNote>لا إشعارات عامة بعد. هنا يظهر ما ينشره المالك للجميع، ومستأجر الغرفة لغرفته.</EmptyNote>}
      <ul className="space-y-2 py-1">
        {data?.news.map((item) => {
          const from = findRoom(item.roomId);
          return (
            <li key={item.id} className="flex items-start rounded-xl border border-line bg-panel ps-3">
              <div className="min-w-0 flex-1 py-2.5">
                <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]"><Words>{item.text}</Words></p>
                <p className="mt-1 text-xs text-soft">
                  <Name>{item.author}</Name> · {from ? roomLabel(from) : AUDIENCES[item.audience]} · {momentText(item.createdAt)}
                </p>
              </div>
              {canRemoveNews(me, item) && (
                <button
                  type="button"
                  disabled={action.busy}
                  aria-label="حذف الإشعار"
                  onClick={() =>
                    action.run(async () => {
                      await post(`announcements/${item.id}/remove`, {});
                      changed();
                    })
                  }
                  className="icon-btn"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Compose({ me, room, onSent }: { me: Me; room: Room; onSent: () => void }) {
  const everyone = can(me, 'broadcast');
  const here = canAnnounceIn(me, room.id);
  const [text, setText] = useState('');
  const [target, setTarget] = useState<string>(everyone ? 'all' : room.id);
  const { busy, error, run } = useAction();
  if (!everyone && !here) return null;

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await post('announcements', target === room.id ? { text, roomId: room.id } : { text, roomId: null, audience: target });
      setText('');
      onSent();
    });
  }

  return (
    <form onSubmit={submit} className="mb-3 space-y-2 border-b border-line pb-3">
      <textarea rows={2} required value={text} maxLength={ANNOUNCEMENT_MAX} aria-label="نص الإشعار العام" placeholder="اكتب إشعاراً عاماً" onChange={(event) => setText(event.target.value)} className="field resize-none" />
      <div className="flex gap-2">
        <select value={target} aria-label="لمن الإشعار" onChange={(event) => setTarget(event.target.value)} className="field min-w-0 flex-1 !py-2">
          {everyone && Object.entries(AUDIENCES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          {here && <option value={room.id}>{roomLabel(room)} فقط</option>}
        </select>
        <button type="submit" disabled={busy || !text.trim()} className="btn btn-main">
          <Megaphone className="size-5" />
          نشر
        </button>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}
