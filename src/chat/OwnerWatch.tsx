import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Eraser, Search, Trash2 } from 'lucide-react';
import type { Message, Person, PrivateChat } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import { momentText } from '../lib/dates';
import type { ChatEngine } from '../lib/engine';
import { useData } from '../lib/useData';
import { ConfirmDialog, ErrorLine } from '../ui/Dialog';
import { Name, Words } from '../ui/PersonName';
import { Attachment } from './Attachment';
import { EmptyNote } from './PersonRow';

/** How many messages the server sends at a time. */
const PAGE = 60;

/** Private conversations, for the owner only. The privacy page and the chat itself say that this exists. */
export function PrivateWatch({ engine, onProfile }: { engine: ChatEngine; onProfile: (person: Person) => void }) {
  const [search, setSearch] = useState('');
  const [wanted, setWanted] = useState('');
  const [open, setOpen] = useState<PrivateChat | null>(null);
  const { data, error } = useData<{ chats: PrivateChat[] }>(`watch?q=${encodeURIComponent(wanted)}`, open === null, 20_000);
  useEffect(() => {
    const timer = setTimeout(() => setWanted(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  if (open) return <Transcript engine={engine} chat={open} onProfile={onProfile} onBack={() => setOpen(null)} />;
  return (
    <section>
      <p className="px-2 pb-2 text-sm leading-relaxed text-soft">
        لك وحدك. يعرف الأعضاء من صفحة الخصوصية والمحادثة نفسها أن المالك يستطيع المراجعة، وكل فتح يُكتب في السجل.
      </p>
      <div className="relative mb-2">
        <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث باسم أحد الطرفين" aria-label="بحث في المحادثات الخاصة" className="field !ps-9" />
      </div>
      <ErrorLine>{error}</ErrorLine>
      {data?.chats.length === 0 && <EmptyNote>لا محادثات خاصة بين الآخرين.</EmptyNote>}
      <ul>
        {data?.chats.map((chat) => (
          <li key={`${chat.a.id}-${chat.b.id}`}>
            <button type="button" onClick={() => setOpen(chat)} className="w-full rounded-lg border-b border-line/60 px-2 py-2 text-start hover:bg-raise focus-visible:-outline-offset-2">
              <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
                <Name className="name-line">{chat.a.name}</Name>
                <span aria-label="مع" className="shrink-0 text-dim">↔</span>
                <Name className="name-line">{chat.b.name}</Name>
              </span>
              <span className="flex items-center gap-2 text-xs text-soft">
                <span className="name-line min-w-0 flex-1"><Words>{chat.preview}</Words></span>
                <span className="shrink-0">{momentText(chat.lastAt)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Transcript({ engine, chat: { a, b }, onProfile, onBack }: { engine: ChatEngine; chat: PrivateChat; onProfile: (person: Person) => void; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [more, setMore] = useState(false);
  const [removing, setRemoving] = useState<Message | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    async (before?: string) => {
      try {
        const page = await get<{ messages: Message[] }>(`watch/messages?${new URLSearchParams({ a: a.id, b: b.id, ...(before ? { before } : {}) })}`);
        setMessages((current) => [...page.messages, ...(before ? (current ?? []) : [])]);
        setMore(page.messages.length === PAGE);
        setError(null);
      } catch (cause) {
        setError(errorText(cause));
      }
    },
    [a.id, b.id]
  );
  useEffect(() => void load(), [load]);

  return (
    <section>
      <header className="flex items-center gap-1 border-b border-line pb-1 text-sm font-bold">
        <button type="button" onClick={onBack} aria-label="رجوع إلى القائمة" className="icon-btn"><ArrowRight className="size-5" /></button>
        <button type="button" onClick={() => onProfile(a)} className="flex min-w-0"><Name className="name-line text-teal">{a.name}</Name></button>
        <span className="text-dim">↔</span>
        <button type="button" onClick={() => onProfile(b)} className="flex min-w-0"><Name className="name-line text-gold">{b.name}</Name></button>
        {messages && messages.length > 0 && (
          <button type="button" onClick={() => setRemoving('all')} aria-label="مسح المحادثة كلها" className="icon-btn ms-auto hover:!text-rose"><Eraser className="size-5" /></button>
        )}
      </header>
      <ErrorLine>{error}</ErrorLine>
      {!messages && !error && <EmptyNote>جارٍ التحميل…</EmptyNote>}
      {messages?.length === 0 && <EmptyNote>لا رسائل باقية في هذه المحادثة.</EmptyNote>}
      {more && <button type="button" onClick={() => void load(messages?.[0]?.createdAt)} className="btn btn-quiet my-2 w-full text-sm">عرض الأقدم</button>}
      <ol className="space-y-2 px-2 py-3">
        {messages?.map((message) => (
          <li key={message.id} className="flex items-start gap-1">
            <div className="min-w-0 flex-1">
            <p className="text-xs text-soft">
              <Name className={`font-bold ${message.sender.id === a.id ? 'text-teal' : 'text-gold'}`}>{message.sender.name}</Name> · {momentText(message.createdAt)}
              {message.viewOnce && (message.opened ? ' · عرض لمرة واحدة، فُتح وحُذف' : ' · عرض لمرة واحدة، لم يُفتح بعد')}
            </p>
            {message.kind === 'text' ? (
              <p dir="auto" className="whitespace-pre-wrap leading-normal [overflow-wrap:anywhere]"><Words>{message.body}</Words></p>
            ) : message.mediaId ? (
              <Attachment kind={message.kind} mediaId={message.mediaId} waits />
            ) : null}
            </div>
            <button type="button" onClick={() => setRemoving(message)} aria-label={`حذف رسالة ${message.sender.name}`} className="icon-btn !size-9 hover:!text-rose"><Trash2 className="size-4" /></button>
          </li>
        ))}
      </ol>
      {removing && (
        <ConfirmDialog
          title={removing === 'all' ? 'مسح المحادثة' : 'حذف الرسالة'}
          text={removing === 'all' ? `تُحذف كل الرسائل والملفات بين ${a.name} و${b.name} عند الطرفين، ولا يمكن استعادتها.` : 'تُحذف الرسالة عند الطرفين، ولا يمكن استعادتها.'}
          action={removing === 'all' ? 'مسح المحادثة' : 'حذف'}
          onConfirm={async () => {
            if (removing === 'all') {
              await post('watch/clear', { a: a.id, b: b.id });
              setMessages([]);
              setMore(false);
            } else {
              await post('messages/delete', { id: removing.id });
              setMessages((current) => current && current.filter(({ id }) => id !== removing.id));
            }
            engine.reload();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
