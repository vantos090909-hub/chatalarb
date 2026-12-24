import { useState, type FormEvent } from 'react';
import { canRename, fitName, RENAME_COST, RENAME_LEVEL } from '../../shared/rules';
import type { Me } from '../../shared/types';
import { post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';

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
          <input value={name} onChange={(e) => setName(fitName(e.target.value))} required className="field" />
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
