import { useState, type FormEvent } from 'react';
import { REASON_MAX, REPORTED_MESSAGES } from '../../shared/rules';
import { roomLabel, type Room } from '../../shared/rooms';
import type { Person, ReportSource } from '../../shared/types';
import { post } from '../lib/api';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';
import { Name, Words } from '../ui/PersonName';

interface Props {
  person: Person;
  /** Offers the person's messages in this room as well as the private conversation. */
  room?: Room;
  onClose: () => void;
}

/** Sends the latest messages to the moderators. The server collects them, so nothing here can alter them. */
export function ReportDialog({ person, room, onClose }: Props) {
  const [source, setSource] = useState<ReportSource>(room ? 'room' : 'private');
  const [reason, setReason] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();

  if (sent) {
    return (
      <Dialog title="وصل البلاغ" onClose={onClose}>
        <p role="status" className="leading-relaxed text-soft">
          أصبح البلاغ والرسائل المرفقة عند الإدارة. يمكنك أيضاً تجاهل <Name>{person.name}</Name> حتى لا ترى رسائله.
        </p>
        <button type="button" onClick={onClose} className="btn btn-main mt-5 w-full">
          تم
        </button>
      </Dialog>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      await post('reports', { person: person.id, source, reason, ...(source === 'room' ? { roomId: room?.id } : {}) });
      setSent(true);
    });
  }

  return (
    <Dialog title="إبلاغ عن إساءة" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {room && (
          <fieldset>
            <legend className="mb-1 text-sm text-soft">أين حدثت الإساءة؟</legend>
            {(
              [
                ['room', `رسائل ${person.name} في ${roomLabel(room)}`],
                ['private', 'محادثتنا الخاصة'],
              ] as const
            ).map(([id, label]) => (
              <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3">
                <input type="radio" name="source" checked={source === id} onChange={() => setSource(id)} className="size-5 shrink-0 accent-teal" />
                <span><Words>{label}</Words></span>
              </label>
            ))}
          </fieldset>
        )}
        <label className="flex flex-col gap-1.5 text-sm text-soft">
          سبب البلاغ (اختياري)
          <textarea rows={2} value={reason} maxLength={REASON_MAX} onChange={(e) => setReason(e.target.value)} className="field resize-none" />
        </label>
        <p className="text-sm leading-relaxed text-soft">
          {source === 'room'
            ? `تُرسل آخر ${REPORTED_MESSAGES} رسائل له في الغرفة إلى الإدارة.`
            : `تُرسل آخر ${REPORTED_MESSAGES} رسائل بينكما، بما فيها رسائلك، إلى الإدارة.`}{' '}
          لا يعرف <Name>{person.name}</Name> أنك أبلغت.
        </p>
        <ErrorLine>{error}</ErrorLine>
        <button type="submit" disabled={busy} className="btn btn-danger w-full">
          {busy ? 'لحظة…' : 'إرسال البلاغ'}
        </button>
      </form>
    </Dialog>
  );
}
