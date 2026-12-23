import { useRef } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { roomLabel, type Room } from '../../shared/rooms';
import { MEDIA_TYPES, ROOM_COLORS } from '../../shared/rules';
import type { Look } from '../../shared/types';
import { post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { checkFile, prepareImage, upload } from '../lib/media';
import { Backdrop } from '../ui/Backdrop';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';

interface Props {
  look: Look;
  /** Set for a room; absent for the entry screen. */
  roomId?: string;
  onSaved: (look: Look) => void;
}

/** A colour and a picture. Each change is saved at once. */
export function LookEditor({ look, roomId, onSaved }: Props) {
  const { busy, error, run } = useAction();
  const picker = useRef<HTMLInputElement>(null);
  const save = (change: () => Promise<{ color?: string | null; image?: string | null }>) =>
    run(async () => {
      const path = roomId ? 'room/look' : 'entry/look';
      onSaved((await post<{ look: Look }>(path, { room: roomId, ...(await change()) })).look);
    });

  return (
    <div className="space-y-4">
      <div className="lattice h-28 overflow-hidden rounded-xl border border-line bg-night p-3">
        <Backdrop look={look} />
        <p className="w-fit rounded-2xl rounded-ss-sm bg-panel px-3 py-1.5 text-sm">معاينة: السلام عليكم</p>
      </div>
      <div role="group" aria-label="اللون" className="flex flex-wrap gap-2">
        <Swatch name="بلا لون" value={null} on={look.color === null} busy={busy} onPick={() => save(async () => ({ color: null }))} />
        {ROOM_COLORS.map(({ value, name }) => (
          <Swatch key={value} name={name} value={value} on={look.color === value} busy={busy} onPick={() => save(async () => ({ color: value }))} />
        ))}
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={() => picker.current?.click()} className="btn btn-quiet min-w-0 flex-1">
          <ImagePlus className="size-5 shrink-0" />
          {look.imageId ? 'تغيير الصورة' : 'إضافة صورة خلفية'}
        </button>
        {look.imageId && (
          <button type="button" disabled={busy} onClick={() => save(async () => ({ image: null }))} aria-label="حذف صورة الخلفية" className="icon-btn">
            <Trash2 className="size-5" />
          </button>
        )}
        <input
          ref={picker}
          type="file"
          hidden
          aria-label="ملف صورة الخلفية"
          accept={MEDIA_TYPES.image.join(',')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            void save(async () => {
              const image = await prepareImage(file);
              checkFile(image);
              return { image: await upload(image, 'backdrop', { roomId }) };
            });
          }}
        />
      </div>
      {busy && <p role="status" className="text-sm text-soft">جارٍ الحفظ…</p>}
      <ErrorLine>{error}</ErrorLine>
    </div>
  );
}

function Swatch({ name, value, on, busy, onPick }: { name: string; value: string | null; on: boolean; busy: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-label={name}
      title={name}
      aria-pressed={on}
      disabled={busy}
      onClick={onPick}
      style={{ backgroundColor: value ?? undefined }}
      className={`grid size-11 place-items-center rounded-lg border-2 text-xs ${on ? 'border-gold' : 'border-line'} ${value ? '' : 'bg-night text-dim'}`}
    >
      {value ? '' : 'بلا'}
    </button>
  );
}

export function RoomLookDialog({ engine, room, look, onClose }: { engine: ChatEngine; room: Room; look: Look | null; onClose: () => void }) {
  return (
    <Dialog title={`مظهر ${roomLabel(room)}`} onClose={onClose}>
      <p className="mb-4 text-sm leading-relaxed text-soft">يرى كل من في الغرفة هذا اللون وهذه الخلفية.</p>
      <LookEditor look={look ?? { color: null, imageId: null }} roomId={room.id} onSaved={(next) => engine.setLook(room.id, next)} />
    </Dialog>
  );
}
