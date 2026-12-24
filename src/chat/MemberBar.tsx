import { useState, type FormEvent } from 'react';
import { Lock, Pencil } from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { canRename, NAME_MAX, RENAME_COST, RENAME_LEVEL, ROLE_LABELS, TITLES } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';
import { AwardIcons, PersonName } from '../ui/PersonName';

interface Props {
  me: Me;
  onRename: () => void;
  onProfile: () => void;
  onLeave: (next: EntryOption | null) => void;
}

/** Rank, level, points and name of the person using the chat. */
export function MemberBar({ me, onRename, onProfile, onLeave }: Props) {
  const guest = me.role === 'guest';

  return (
    <div className="flex items-center gap-2 text-sm">
      <button type="button" onClick={onProfile} aria-label="ملفي الشخصي" className="rounded-lg">
        <LevelStar person={me} className="size-9" />
      </button>
      <div className="min-w-0">
        <div className="flex items-center gap-1">
          <PersonName person={me} className="!max-w-28 font-bold min-[25rem]:!max-w-36 sm:!max-w-44" />
          {!guest && (
            <button
              type="button"
              onClick={onRename}
              aria-label={canRename(me) ? 'تعديل الاسم' : `تعديل الاسم، يُفتح عند المستوى ${RENAME_LEVEL}`}
              className="-my-2 grid size-8 place-items-center rounded-lg text-dim hover:text-gold"
            >
              {canRename(me) ? <Pencil className="size-3.5" /> : <Lock className="size-3.5" />}
            </button>
          )}
        </div>
        <p className="flex gap-2 whitespace-nowrap text-xs text-soft">
          <span className="text-gold">{me.title ? TITLES[me.title].label : ROLE_LABELS[me.role]}</span>
          <span>المستوى {me.points}</span>
          {!guest && <span className="hidden min-[22rem]:inline">النقاط {me.points}</span>}
          <AwardIcons person={me} />
        </p>
      </div>
      {guest && (
        <button type="button" onClick={() => onLeave('signUp')} className="btn btn-main hidden !min-h-9 whitespace-nowrap !px-3 text-sm min-[23.5rem]:inline-flex">
          إنشاء حساب
        </button>
      )}
    </div>
  );
}

/** Opened by the screen, not the bar: the bar hides when the phone keyboard takes its space. */
export function RenameDialog({ engine, me, onClose }: { engine: ChatEngine; me: Me; onClose: () => void }) {
  const [name, setName] = useState(me.name);
  const { busy, error, run } = useAction();

  if (!canRename(me)) {
    return (
      <Dialog title="تعديل الاسم" onClose={onClose}>
        <p className="leading-relaxed text-soft">
          يُفتح تعديل الاسم عند المستوى {RENAME_LEVEL}. مستواك الآن {me.points}، والمالك هو من يرفع النقاط.
        </p>
      </Dialog>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const { me: next } = await post<{ me: Me }>('me/name', { name });
      engine.setMe(next);
      engine.reload();
      onClose();
    });
  }

  return (
    <Dialog title="تعديل الاسم" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <label className="flex flex-col gap-1.5 text-sm text-soft">
          الاسم الجديد
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} required className="field" />
        </label>
        <p className="text-sm text-soft">
          {me.role === 'owner'
            ? 'تعديل اسم المالك بلا خصم.'
            : `تُخصم نقطة واحدة، فيصبح رصيدك ومستواك ${me.points - RENAME_COST}.`}
        </p>
        <ErrorLine>{error}</ErrorLine>
        <button type="submit" disabled={busy || !name.trim() || name.trim() === me.name} className="btn btn-main w-full">
          {busy ? 'لحظة…' : 'حفظ الاسم'}
        </button>
      </form>
    </Dialog>
  );
}
