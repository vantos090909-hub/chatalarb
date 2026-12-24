import { useState } from 'react';
import { KeyRound, LockOpen } from 'lucide-react';
import { DEFAULT_ROOM_ID, PASSWORD_MAX, PASSWORD_MIN, ROOM_NAME_MAX, roomLabel, type Room } from '../../shared/rooms';
import { roomParts, type RoomPart } from '../../shared/rules';
import type { Look, Me } from '../../shared/types';
import { post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';
import { LookEditor } from './LookEditor';

interface Props {
  engine: ChatEngine;
  room: Room;
  look: Look | null;
  /** What this person may change here, as the matrix and the room's own setting have it now. */
  parts: RoomPart[];
  onChanged?: () => Promise<void> | void;
}

/** What `me` may change in a room, leaving out the password of the main room, which has none. */
export const partsOf = (me: Me, room: Room): RoomPart[] =>
  roomParts(me, room).filter((part) => part !== 'password' || room.id !== DEFAULT_ROOM_ID);

/** The name, colour, background and password of one room. Each part shows only while it is allowed. */
export function RoomCustomize({ engine, room, look, parts, onChanged }: Props) {
  const changed = async () => {
    engine.poke();
    await onChanged?.();
  };
  const looks = (['color', 'image'] as const).filter((part) => parts.includes(part));
  return (
    <div className="space-y-5">
      {parts.includes('name') && <RoomName key={room.name} room={room} onChanged={changed} />}
      {looks.length > 0 && (
        <LookEditor
          look={look ?? { color: null, imageId: null }}
          parts={looks}
          roomId={room.id}
          onSaved={(next) => {
            engine.setLook(room.id, next);
            void onChanged?.();
          }}
        />
      )}
      {parts.includes('password') && <RoomPassword room={room} onChanged={changed} />}
    </div>
  );
}

function RoomName({ room, onChanged }: { room: Room; onChanged: () => Promise<void> }) {
  const [name, setName] = useState(room.name);
  const { busy, error, run } = useAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await post('room/name', { room: room.id, name });
          await onChanged();
        });
      }}
    >
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          اسم الغرفة
          <input required value={name} maxLength={ROOM_NAME_MAX} onChange={(event) => setName(event.target.value)} className="field" />
        </label>
        <button type="submit" disabled={busy || !name.trim() || name.trim() === room.name} className="btn btn-quiet">تغيير الاسم</button>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}

function RoomPassword({ room, onChanged }: { room: Room; onChanged: () => Promise<void> }) {
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  const save = (next: string | null) =>
    run(async () => {
      await post('room/password', { room: room.id, password: next });
      setPassword('');
      await onChanged();
    });
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void save(password.trim());
      }}
      className="space-y-2"
    >
      <p className="text-sm leading-relaxed text-soft">
        {room.guarded
          ? 'الغرفة مقفلة بكلمة سر الآن. تغييرها يطلب الكلمة الجديدة من كل من دخل بالقديمة.'
          : 'عند القفل يُطلب من كل من في الغرفة كتابة الكلمة. يدخل المالك ومن يدير الغرف ومستأجرها بلا كلمة سر.'}
      </p>
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          {room.guarded ? 'كلمة سر جديدة' : 'كلمة سر الغرفة'}
          <input
            dir="auto"
            value={password}
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            required
            autoComplete="off"
            autoCapitalize="none"
            onChange={(event) => setPassword(event.target.value)}
            className="field"
          />
        </label>
        <button type="submit" disabled={busy || password.trim().length < PASSWORD_MIN} className="btn btn-quiet">
          <KeyRound className="size-5" />
          {room.guarded ? 'تغيير' : 'قفل'}
        </button>
      </div>
      {room.guarded && (
        <button type="button" disabled={busy} onClick={() => save(null)} className="btn btn-quiet w-full">
          <LockOpen className="size-5" />
          إزالة كلمة السر
        </button>
      )}
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}

export function RoomCustomizeDialog({ onClose, ...props }: Props & { onClose: () => void }) {
  return (
    <Dialog title={`تخصيص ${roomLabel(props.room)}`} onClose={onClose}>
      <RoomCustomize {...props} />
    </Dialog>
  );
}

/** Stands in for the writing box while a room asks for its password. */
export function PasswordGate({ engine, room }: { engine: ChatEngine; room: Room }) {
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await post('room/enter', { room: room.id, password });
          engine.reload();
        });
      }}
      className="shrink-0 border-t border-line bg-deep px-3 py-3"
    >
      <div className="mx-auto flex max-w-md items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-soft">
          كلمة سر {roomLabel(room)}
          <input
            type="password"
            value={password}
            maxLength={PASSWORD_MAX}
            required
            autoComplete="off"
            onChange={(event) => setPassword(event.target.value)}
            className="field"
          />
        </label>
        <button type="submit" disabled={busy || !password} className="btn btn-main">دخول</button>
      </div>
      <div className="mx-auto max-w-md"><ErrorLine>{error}</ErrorLine></div>
    </form>
  );
}
