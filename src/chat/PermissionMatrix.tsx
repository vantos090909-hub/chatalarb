import { useEffect, useState } from 'react';
import { GUEST_MESSAGE_MAX, MEDIA_LEVEL_MAX, POLICY_GROUPS, type Policy, type PolicyGroup } from '../../shared/permissions';
import { get, post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { ErrorLine, useAction } from '../ui/Dialog';
import { SaveBar } from '../ui/SaveBar';
import { Switch } from '../ui/Switch';
import { EmptyNote } from './PersonRow';

const ALPHABET = new Intl.Collator('ar');
const NOTES: Partial<Record<PolicyGroup, string>> = {
  owners: 'لمن عيّنته أنت بلقب «مالك». المالك الأول تبقى له كل الصلاحيات دائماً، مهما كان هنا.',
  admins: 'مفاتيح الغرفة الأربعة (الاسم واللون والخلفية وكلمة السر) لمستأجر الغرفة في غرفته وحدها. لا يصل أحد بها إلى غرف المالك أو المستشار.',
  members: 'تشمل العضو والعضو المميز والمشرف والأدمن والمستشار.',
  advisors: 'فوق الأدمن وتحت المالك. لا يصل المستشار إلى حساب المالك ولا إلى المحادثات الخاصة ولا إلى هذه المصفوفة مهما فُعّل هنا.',
};
const CHANGES = new Intl.PluralRules('ar');
const changesText = (count: number) =>
  ({ zero: '', one: 'تغيير واحد لم يُحفظ', two: 'تغييران لم يُحفظا', few: `${count} تغييرات لم تُحفظ`, many: `${count} تغييراً لم يُحفظ`, other: `${count} تغيير لم يُحفظ` })[
    CHANGES.select(count)
  ];

/** Lists of switches in alphabetical order, saved together: who may do what, or which parts of the chat are on. */
export function PermissionMatrix({ engine, groups }: { engine: ChatEngine; groups: PolicyGroup[] }) {
  const [saved, setSaved] = useState<Policy | null>(null);
  const [draft, setDraft] = useState<Policy | null>(null);
  const [done, setDone] = useState(false);
  const { busy, error, run } = useAction();

  const take = ({ policy }: { policy: Policy }) => {
    setSaved(policy);
    setDraft(policy);
  };
  useEffect(() => void run(async () => take(await get<{ policy: Policy }>('policy'))), []);
  if (!saved || !draft) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;

  const edit = (next: Policy) => {
    setDone(false);
    setDraft(next);
  };
  const values = (policy: Policy, group: PolicyGroup) => policy[group] as Record<string, boolean>;
  const count =
    groups.reduce((sum, group) => sum + Object.entries(values(draft, group)).filter(([key, on]) => values(saved, group)[key] !== on).length, 0) +
    Number(draft.guestMessage !== saved.guestMessage) +
    Number(draft.mediaLevel !== saved.mediaLevel);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run(async () => {
          const change: Partial<Policy> = Object.fromEntries(groups.map((group) => [group, draft[group]]));
          if (groups.includes('guests')) change.guestMessage = draft.guestMessage;
          if (groups.includes('members')) change.mediaLevel = draft.mediaLevel;
          take(await post<{ policy: Policy }>('policy', change));
          setDone(true);
          engine.poke();
        });
      }}
    >
      {groups.map((group) => {
        const { label, permissions } = POLICY_GROUPS[group];
        const rows = Object.entries(permissions as Record<string, { label: string; hint?: string }>).sort(([, a], [, b]) => ALPHABET.compare(a.label, b.label));
        return (
          <section key={group} aria-label={label} className="px-2 pb-4">
            <h3 className="text-base font-bold text-gold">{label}</h3>
            {NOTES[group] && <p className="text-xs leading-relaxed text-soft">{NOTES[group]}</p>}
            {rows.map(([key, row]) => (
              <div key={key}>
                <Switch
                  small
                  label={row.label}
                  hint={row.hint}
                  on={values(draft, group)[key]}
                  disabled={busy}
                  onChange={(on) => edit({ ...draft, [group]: { ...draft[group], [key]: on } })}
                />
                {group === 'guests' && key === 'message' && draft.guests.message && (
                  <label className="flex flex-col gap-1 border-b border-line py-2 text-xs text-soft">
                    نص رسالة المنع
                    <textarea rows={2} value={draft.guestMessage} maxLength={GUEST_MESSAGE_MAX} onChange={(event) => edit({ ...draft, guestMessage: event.target.value })} className="field resize-none" />
                  </label>
                )}
                {group === 'members' && key === 'mediaLevel' && draft.members.mediaLevel && (
                  <label className="flex items-center gap-3 border-b border-line py-2 text-xs text-soft">
                    <span className="flex-1">أقل مستوى</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={MEDIA_LEVEL_MAX}
                      required
                      value={Number.isNaN(draft.mediaLevel) ? '' : draft.mediaLevel}
                      onChange={(event) => edit({ ...draft, mediaLevel: event.target.valueAsNumber })}
                      className="field !w-20 !py-1"
                    />
                  </label>
                )}
              </div>
            ))}
          </section>
        );
      })}
      <SaveBar busy={busy} dirty={count > 0} error={error} note={count > 0 ? changesText(count) : done ? 'حُفظ، ويعمل الآن عند الجميع.' : null} />
    </form>
  );
}
