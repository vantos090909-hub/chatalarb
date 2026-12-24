import { useState } from 'react';
import { Eraser, Lock, LockOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { COUNTRIES } from '../../shared/countries';
import { DEFAULT_ROOM_ID, ROOM_GROUPS, ROOM_HINT_MAX, ROOM_NAME_MAX, roomLabel, type RoomGroup } from '../../shared/rooms';
import { can } from '../../shared/permissions';
import type { ManagedRoom, Me, Person } from '../../shared/types';
import { post } from '../lib/api';
import { dateText } from '../lib/dates';
import type { ChatEngine } from '../lib/engine';
import { useData } from '../lib/useData';
import { ConfirmDialog, ErrorLine, useAction } from '../ui/Dialog';
import { Name } from '../ui/PersonName';
import { EmptyNote } from './PersonRow';
import { partsOf, RoomCustomize } from './RoomCustomize';
import { RoomIcon } from './RoomIcon';

interface Props {
  engine: ChatEngine;
  me: Me;
  onProfile: (person: Person) => void;
  /** The list reloads when a profile closes, since rooms are let from there. */
  paused: boolean;
}

/** Opens, changes, locks, clears and deletes rooms. A tenant finds only the rooms they rent, with what they may change there. */
export function Rooms({ engine, me, onProfile, paused }: Props) {
  const manages = can(me, 'rooms');
  const { data, error, load } = useData<{ rooms: ManagedRoom[] }>('rooms', paused);
  const [open, setOpen] = useState<string | null>(null);
  const [removing, setRemoving] = useState<ManagedRoom | null>(null);
  const [clearing, setClearing] = useState<ManagedRoom | null>(null);
  const lock = useAction();
  const changed = async () => {
    await load();
    engine.poke();
  };
  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;

  return (
    <section>
      {!manages && <p className="px-2 pb-2 text-sm leading-relaxed text-soft">غرفتك المستأجرة، وما يسمح لك المالك بتغييره فيها.</p>}
      {manages && <p className="px-2 pb-2 text-sm leading-relaxed text-soft">تُؤجَّر الغرفة من ملف الشخص: اختر «مستأجر غرفة» في الرتبة. الغرفة المقفلة يقرؤها الجميع، ولا يكتب فيها إلا مستأجرها ومن يدير الغرف. وللقفل بكلمة سر افتح تعديل الغرفة.</p>}
      {manages && (open === 'new' ? (
        <div className="mb-3 rounded-xl border border-gold/50 p-3">
          <RoomForm onCancel={() => setOpen(null)} onSaved={async () => { await changed(); setOpen(null); }} />
        </div>
      ) : (
        <button type="button" onClick={() => setOpen('new')} className="btn btn-main mb-3 w-full"><Plus className="size-5" />غرفة جديدة</button>
      ))}
      <ErrorLine>{error ?? lock.error}</ErrorLine>
      <ul>
        {data.rooms.map((room) => (
          <li key={room.id} className="border-b border-line/60">
            <div className="flex items-center gap-2 ps-2">
              <RoomIcon room={room} />
              <span className="min-w-0 flex-1 py-1.5 leading-tight">
                <span className="block font-medium">{room.name}</span>
                <span className="block text-xs text-soft">
                  {room.locked && <span className="text-rose">مقفلة · </span>}
                  {room.guarded && <span className="text-gold">بكلمة سر · </span>}
                  {room.vipOnly && 'للمميزين · '}
                  {room.tenant ? (
                    <>
                      المستأجر <button type="button" onClick={() => onProfile(room.tenant!)} className="text-teal underline underline-offset-4"><Name>{room.tenant.name}</Name></button> حتى {dateText(room.rentEndsAt!)}
                      {!room.tenantStyles && ' · بلا تخصيص'}
                    </>
                  ) : (
                    'غير مؤجرة'
                  )}
                </span>
              </span>
              <button type="button" aria-expanded={open === room.id} aria-label={`تعديل ${roomLabel(room)}`} onClick={() => setOpen(open === room.id ? null : room.id)} className="icon-btn !w-9"><Pencil className="size-4.5" /></button>
              {manages && <><button
                type="button"
                disabled={lock.busy}
                aria-pressed={room.locked}
                aria-label={`${room.locked ? 'فتح' : 'قفل'} ${roomLabel(room)}`}
                onClick={() => lock.run(async () => { await post('rooms/lock', { id: room.id, locked: !room.locked }); await changed(); })}
                className="icon-btn !w-9"
              >
                {room.locked ? <Lock className="size-4.5 text-rose" /> : <LockOpen className="size-4.5" />}
              </button>
              <button type="button" aria-label={`مسح رسائل ${roomLabel(room)}`} onClick={() => setClearing(room)} className="icon-btn !w-9 hover:!text-rose"><Eraser className="size-4.5" /></button>
              {room.id !== DEFAULT_ROOM_ID && (
                <button type="button" aria-label={`حذف ${roomLabel(room)}`} onClick={() => setRemoving(room)} className="icon-btn !w-9 hover:!text-rose"><Trash2 className="size-4.5" /></button>
              )}</>}
            </div>
            {open === room.id && (
              <div className="space-y-4 px-2 pb-4 pt-2">
                {manages && <RoomForm room={room} onCancel={() => setOpen(null)} onSaved={async () => { await changed(); setOpen(null); }} />}
                {/* The form above already has the name. */}
                <RoomCustomize engine={engine} room={room} look={room.look} parts={partsOf(me, room).filter((part) => !manages || part !== 'name')} onChanged={load} />
              </div>
            )}
          </li>
        ))}
      </ul>
      {clearing && (
        <ConfirmDialog
          title={`مسح رسائل ${roomLabel(clearing)}`}
          text="تُحذف كل رسائل الغرفة ووسائطها عند الجميع. تبقى الغرفة ومن فيها. لا يمكن التراجع."
          action="مسح الرسائل"
          onConfirm={async () => {
            await post('rooms/clear', { id: clearing.id });
            engine.reload();
          }}
          onClose={() => setClearing(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          title={`حذف ${roomLabel(removing)}`}
          text={`تُغلق الغرفة فوراً وينتقل من فيها إلى الغرفة العامة، وتُحذف رسائلها وملفاتها خلال ساعة${removing.tenant ? `، وينتهي تأجير ${removing.tenant.name}` : ''}. لا يمكن التراجع.`}
          action="حذف الغرفة"
          onConfirm={async () => {
            await post('rooms/remove', { id: removing.id });
            await changed();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </section>
  );
}

function RoomForm({ room, onSaved, onCancel }: { room?: ManagedRoom; onSaved: () => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState(room?.name ?? '');
  const [hint, setHint] = useState(room?.hint ?? '');
  const [group, setGroup] = useState<RoomGroup>(room?.group ?? 'public');
  const [flag, setFlag] = useState(room?.flag ?? '');
  const [vipOnly, setVipOnly] = useState(room?.vipOnly ?? false);
  const [tenantStyles, setTenantStyles] = useState(room?.tenantStyles ?? true);
  const { busy, error, run } = useAction();
  const check = (label: string, on: boolean, set: (on: boolean) => void) => (
    <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-sm">
      <input type="checkbox" checked={on} onChange={(event) => set(event.target.checked)} className="size-5 shrink-0 accent-teal" />
      {label}
    </label>
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          await post('rooms', { id: room?.id, name, hint, group, flag: flag || null, vipOnly, tenantStyles });
          await onSaved();
        });
      }}
      className="space-y-2"
    >
      <label className="flex flex-col gap-1 text-sm text-soft">
        اسم الغرفة
        <input required value={name} maxLength={ROOM_NAME_MAX} onChange={(event) => setName(event.target.value)} className="field" />
      </label>
      <label className="flex flex-col gap-1 text-sm text-soft">
        وصف قصير (اختياري)
        <input value={hint} maxLength={ROOM_HINT_MAX} onChange={(event) => setHint(event.target.value)} className="field" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 flex-col gap-1 text-sm text-soft">
          القسم
          <select value={group} onChange={(event) => setGroup(event.target.value as RoomGroup)} className="field">
            {ROOM_GROUPS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-sm text-soft">
          العلم
          <select value={flag} onChange={(event) => setFlag(event.target.value)} className="field">
            <option value="">بلا علم</option>
            {COUNTRIES.map(({ code, name: country }) => <option key={code} value={code}>{country}</option>)}
          </select>
        </label>
      </div>
      {room?.id !== DEFAULT_ROOM_ID && check('للأعضاء المميزين والألقاب والإدارة فقط', vipOnly, setVipOnly)}
      {check('يسمح لمستأجرها بتخصيصها: الاسم واللون والخلفية وكلمة السر، بحسب مصفوفة الصلاحيات', tenantStyles, setTenantStyles)}
      <ErrorLine>{error}</ErrorLine>
      <div className="flex gap-2">
        <button type="submit" disabled={busy || !name.trim()} className="btn btn-main flex-1">{room ? 'حفظ الغرفة' : 'إنشاء الغرفة'}</button>
        <button type="button" onClick={onCancel} className="btn btn-quiet">إلغاء</button>
      </div>
    </form>
  );
}
