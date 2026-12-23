import { useEffect, useState } from 'react';
import type { Profile, UserRole } from '../../supabase/src/types/chat';

const ROLE_LABELS: Record<UserRole, string> = {
  guest: 'زائر',
  member: 'عضو',
  vip: 'VIP',
  admin: 'مشرف',
  owner: 'المالك',
};

interface Props {
  member: Profile;
  onRename: (username: string) => Promise<boolean>;
  onSignOut: () => void;
}

export function AccountBar({ member, onRename, onSignOut }: Props) {
  const [name, setName] = useState(member.username);
  const [failed, setFailed] = useState(false);

  useEffect(() => setName(member.username), [member.username]);

  async function save() {
    const next = name.trim();
    if (!next || next === member.username) {
      setName(member.username);
      setFailed(false);
      return;
    }
    setFailed(!(await onRename(next)));
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {failed && (
        <span role="alert" className="text-xs text-red-300">
          لم يُحفظ الاسم
        </span>
      )}
      <span className="rounded bg-sky-500/20 px-2 py-1 text-xs text-sky-300">
        {ROLE_LABELS[member.role]}
        <span className="hidden sm:inline">
          {' '}
          · المستوى {member.level} · النقاط {member.points}
        </span>
      </span>
      <input
        value={name}
        maxLength={30}
        onChange={(e) => setName(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-sm w-20 sm:w-28"
        aria-label="اسم المستخدم"
      />
      <button
        type="button"
        onClick={onSignOut}
        className="rounded border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:bg-slate-800"
      >
        خروج
      </button>
    </div>
  );
}
