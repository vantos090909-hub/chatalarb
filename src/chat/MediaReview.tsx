import { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { MediaItem, Person } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import { momentText } from '../lib/dates';
import type { ChatEngine } from '../lib/engine';
import { findRoom } from '../lib/rooms';
import { ConfirmDialog, ErrorLine } from '../ui/Dialog';
import { Name } from '../ui/PersonName';
import { Attachment } from './Attachment';
import { EmptyNote } from './PersonRow';

type Place = 'room' | 'private';
const PLACES: { id: Place; label: string }[] = [
  { id: 'room', label: 'العام' },
  { id: 'private', label: 'الخاص' },
];

/** Every picture, video and recording sent in rooms or in private, for the first owner to look at and delete. */
export function MediaReview({ engine, onProfile }: { engine: ChatEngine; onProfile: (person: Person) => void }) {
  const [place, setPlace] = useState<Place>('room');
  const [list, setList] = useState<MediaItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<MediaItem | null>(null);

  // Another list may be chosen before this one arrives.
  const asked = useRef(0);

  const load = useCallback(
    async (before?: string) => {
      const ask = ++asked.current;
      try {
        const page = await get<{ media: MediaItem[]; more: boolean }>(`watch/media?${new URLSearchParams({ place, ...(before ? { before } : {}) })}`);
        if (ask !== asked.current) return;
        setList((current) => [...(before ? (current ?? []) : []), ...page.media]);
        setMore(page.more);
        setError(null);
      } catch (cause) {
        if (ask === asked.current) setError(errorText(cause));
      }
    },
    [place]
  );
  useEffect(() => {
    setList(null);
    void load();
  }, [load]);

  return (
    <section>
      <p className="px-2 pb-2 text-sm leading-relaxed text-soft">
        لك وحدك. الحذف يزيل الملف عند الجميع. وإيقاف الصور أو الفيديو أو الصوت كله من «الميزات» و«مصفوفة الصلاحيات».
      </p>
      <div role="group" aria-label="مكان الوسائط" className="flex gap-1 pb-2">
        {PLACES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={place === id} onClick={() => setPlace(id)} className={`min-h-8 flex-1 rounded-full border px-2.5 text-sm ${place === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`}>
            {label}
          </button>
        ))}
      </div>
      <ErrorLine>{error}</ErrorLine>
      {!list && !error && <EmptyNote>جارٍ التحميل…</EmptyNote>}
      {list?.length === 0 && <EmptyNote>لا وسائط هنا.</EmptyNote>}
      <ul className="space-y-2">
        {list?.map((item) => (
          <li key={item.id} className="rounded-xl border border-line p-2.5">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 text-xs leading-relaxed text-soft">
                <button type="button" onClick={() => onProfile(item.sender)} className="max-w-full text-sm font-bold text-teal"><Name>{item.sender.name}</Name></button>
                {item.recipient ? <> إلى <Name className="text-ink">{item.recipient.name}</Name></> : ` في ${findRoom(item.roomId)?.name ?? 'غرفة محذوفة'}`}
                <span className="block">{momentText(item.createdAt)}{item.viewOnce && ' · عرض لمرة واحدة، لم تُفتح بعد'}</span>
              </p>
              <button type="button" aria-label={`حذف ملف ${item.sender.name}`} onClick={() => setRemoving(item)} className="icon-btn hover:!text-rose"><Trash2 className="size-4.5" /></button>
            </div>
            <div className="mt-1.5"><Attachment kind={item.kind} mediaId={item.id} waits /></div>
          </li>
        ))}
      </ul>
      {more && <button type="button" onClick={() => void load(list?.[list.length - 1]?.createdAt)} className="btn btn-quiet mt-2 w-full text-sm">عرض الأقدم</button>}
      {removing && (
        <ConfirmDialog
          title="حذف الملف"
          text="يُحذف الملف ورسالته عند الجميع، ولا يمكن استعادته."
          action="حذف"
          onConfirm={async () => {
            await post('messages/delete', { id: removing.messageId });
            setList((current) => current && current.filter(({ id }) => id !== removing.id));
            engine.reload();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}
