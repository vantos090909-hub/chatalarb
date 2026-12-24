import { useEffect, useState } from 'react';
import { Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { Room } from '../../shared/rooms';
import { canSanction, canChangePoints, canSeeAccess, canChangeRole, canRentTo, canRenameOthers, DIAMOND_LEVEL, GUEST_HOURS, isOwner, PROFILE_LEVEL, RENAME_COST, ROLE_LABELS } from '../../shared/rules';
import type { Me, MemberStats, Person, PersonProfile } from '../../shared/types';
import { post } from '../lib/api';
import { display } from '../lib/display';
import type { ChatEngine } from '../lib/engine';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { FrameControl } from './FrameControl';
import { BanControl, NameAndLevel } from './PersonControls';
import { EmptyNote, PersonRow } from './PersonRow';
import { RankControl } from './RankControl';
import { RoomActions } from './RoomActions';

const KINDS: { id: keyof Omit<MemberStats, 'oldGuests'>; label: string }[] = [
  { id: 'all', label: 'الكل' },
  { id: 'members', label: 'الأعضاء' },
  { id: 'guests', label: 'الزوار' },
  { id: 'ranks', label: 'الرتب' },
  { id: 'titles', label: 'الألقاب الملكية' },
  { id: 'level10', label: `المستوى ${PROFILE_LEVEL}+` },
  { id: 'level20', label: `المستوى ${DIAMOND_LEVEL}+` },
];

interface Props {
  engine: ChatEngine;
  me: Me;
  room: Room;
  onProfile: (person: Person) => void;
  /** The list reloads when a profile closes, since points or rank may have changed. */
  paused: boolean;
}

/** Everyone, with their level and rank. The button beside a name opens the rank, kick and mute, name, level and ban in place; the profile has the rest. */
export function Members({ engine, me, room, onProfile, paused }: Props) {
  const [search, setSearch] = useState('');
  const [wanted, setWanted] = useState('');
  const [kind, setKind] = useState<(typeof KINDS)[number]['id']>('all');
  const [editing, setEditing] = useState<string | null>(null);
  const [cleaned, setCleaned] = useState<number | null>(null);
  const { busy, error, run } = useAction();
  const list = useData<{ people: Person[] }>(`members?${new URLSearchParams({ q: wanted, kind })}`, paused);
  const stats = useData<MemberStats>('members/stats', paused);

  useEffect(() => {
    const timer = setTimeout(() => setWanted(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const reload = async () => {
    await Promise.all([list.load(), stats.load()]);
    engine.reload();
  };

  return (
    <section className="space-y-2">
      <details className="mx-2 rounded-xl border border-line px-3 text-sm">
        <summary className="cursor-pointer py-2 text-teal">قواعد المستويات وتنظيف الزوار</summary>
        <div className="space-y-2 pb-3 leading-relaxed text-soft">
          <p>المستوى {PROFILE_LEVEL}+: تعديل الاسم مقابل نقطة ({RENAME_COST})، والصورة الشخصية والسيرة والستوري.</p>
          <p>{display().mediaLevel > 0 ? `المستوى ${display().mediaLevel}+: الوسائط في الغرف.` : 'الوسائط في الغرف بلا حد مستوى.'} المستوى {DIAMOND_LEVEL}+: ألماسة بجانب الاسم.</p>
          <p>العضو المميز وصاحب اللقب الملكي: كل ذلك بأي مستوى، مع صالة المميزين وأغنية الملف.</p>
          <p>مزايا المستويات للأعضاء المسجلين فقط، ولا تعمل للزائر مهما ارتفع مستواه.</p>
          <p>{display().guestsExpire ? `يُحذف الزائر ورسائله تلقائياً بعد ${GUEST_HOURS / 24} أيام من آخر زيارة، والفحص كل ساعة.` : 'التنظيف التلقائي متوقف من مصفوفة الصلاحيات.'}</p>
          {isOwner(me.role) && <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                setCleaned((await post<{ removed: number }>('members/clean', {})).removed);
                await reload();
              })
            }
            className="btn btn-quiet w-full"
          >
            <Trash2 className="size-5" />
            تنظيف الزوار المنتهين الآن ({stats.data?.oldGuests ?? 0})
          </button>}
          {cleaned !== null && <p role="status" className="text-teal">حُذف {cleaned} من الزوار.</p>}
        </div>
      </details>
      <div className="relative">
        <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث عن عضو أو زائر" aria-label="بحث عن عضو أو زائر" className="field !ps-9" />
      </div>
      <div role="group" aria-label="تصفية الأعضاء" className="flex flex-wrap gap-1">
        {KINDS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)} className={`min-h-8 rounded-full border px-2.5 text-sm ${kind === id ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`}>
            {label} {stats.data && <span className="font-bold tabular-nums text-teal">{stats.data[id]}</span>}
          </button>
        ))}
      </div>
      <ErrorLine>{list.error ?? stats.error ?? error}</ErrorLine>
      {list.data?.people.length === 0 && <EmptyNote>لا أحد هنا بهذه المواصفات.</EmptyNote>}
      <ul>
        {list.data?.people.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            detail={`${ROLE_LABELS[person.role]} · المستوى ${person.points}`}
            onOpen={onProfile}
            below={
              editing === person.id && (
                <div className="space-y-2 px-1 pb-3">
                  <RankControl me={me} person={person} onChanged={reload} />
                  <RoomActions engine={engine} me={me} person={person} room={room} onChanged={reload} />
                  <NameAndLevel me={me} person={person} onChanged={reload} />
                  <FrameControl me={me} person={person} onChanged={reload} />
                  {canSeeAccess(me, person) && <MemberBan me={me} person={person} onChanged={reload} />}
                </div>
              )
            }
          >
            {person.id !== me.id && person.role !== 'owner' && (canSanction(me, person, '*') || [canRenameOthers, canChangePoints, canChangeRole, canRentTo, canSeeAccess].some((allowed) => allowed(me, person))) && (
              <button type="button" aria-expanded={editing === person.id} aria-label={`التحكم في ${person.name}`} onClick={() => setEditing(editing === person.id ? null : person.id)} className="icon-btn">
                <SlidersHorizontal className={`size-5 ${editing === person.id ? 'text-gold' : ''}`} />
              </button>
            )}
          </PersonRow>
        ))}
      </ul>
    </section>
  );
}

/** The address and the bans are not part of the list, so they load when the controls open. */
function MemberBan({ me, person, onChanged }: { me: Me; person: Person; onChanged: () => Promise<void> }) {
  const { data, error, load } = useData<PersonProfile>(`people/${person.id}`);
  if (!data?.access) return <ErrorLine>{error}</ErrorLine>;
  return (
    <BanControl
      me={me}
      person={person}
      access={data.access}
      onChanged={async () => {
        await Promise.all([load(), onChanged()]);
      }}
    />
  );
}
