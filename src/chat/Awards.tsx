import { Fragment, useEffect, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { AWARDS, canAward, ROLE_LABELS } from '../../shared/rules';
import type { Award, Me, Person } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { ErrorLine, useAction } from '../ui/Dialog';
import { presenceText } from './Directory';
import { EmptyNote, PersonRow } from './PersonRow';

interface PickerProps {
  person: Person;
  onChanged: (awards: Award[]) => unknown;
}

/** Every award as a switch: a press gives it, another takes it back. */
export function AwardPicker({ person, onChanged }: PickerProps) {
  const { busy, error, run } = useAction();
  return (
    <>
      <div role="group" aria-label={`تيجان وأوسمة ${person.name}`} className="grid grid-cols-4 gap-1.5">
        {(Object.keys(AWARDS) as Award[]).map((id) => {
          const on = person.awards.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { awards } = await post<{ awards: Award[] }>(`people/${person.id}/award`, { award: id, on: !on });
                  await onChanged(awards);
                })
              }
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg border text-xs ${
                on ? 'border-gold bg-gold-deep font-bold text-gold' : 'border-line text-soft hover:bg-raise'
              }`}
            >
              <span aria-hidden="true" className="text-xl leading-none">{AWARDS[id].icon}</span>
              {AWARDS[id].label}
            </button>
          );
        })}
      </div>
      <ErrorLine>{error}</ErrorLine>
    </>
  );
}

interface PanelProps {
  engine: ChatEngine;
  me: Me;
  /** True while a profile is open; the list reloads when it closes, since awards may have changed there. */
  paused: boolean;
}

/** Finds a member or guest and gives them awards, or takes them back. */
export function AwardsPanel({ engine, me, paused }: PanelProps) {
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<Person[] | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (paused) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const found = await get<{ people: Person[] }>(`awards?q=${encodeURIComponent(search)}`);
        if (!current) return;
        setPeople(found.people);
        setError(null);
      } catch (cause) {
        if (current) setError(errorText(cause));
      }
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [search, paused]);

  return (
    <section>
      <h3 className="px-2 py-2 text-sm font-medium text-gold">التيجان والأوسمة</h3>
      <p className="px-2 pb-2 text-sm leading-relaxed text-soft">اختر عضواً أو زائراً، ثم اضغط على الوسام لمنحه، واضغط عليه ثانية لإزالته.</p>
      <div className="relative mb-2">
        <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث عن عضو أو زائر" aria-label="بحث عن عضو أو زائر" className="field !ps-9" />
      </div>
      <ErrorLine>{error}</ErrorLine>
      {people?.length === 0 && <EmptyNote>لا أحد بهذا الاسم.</EmptyNote>}
      <ul>
        {people?.map((person) => {
          const open = opened === person.id;
          return (
            <Fragment key={person.id}>
              <PersonRow person={person} detail={`${ROLE_LABELS[person.role]}${person.online ? ` · ${presenceText(person)}` : ''}`} expanded={open} onOpen={() => setOpened(open ? null : person.id)}>
                <ChevronDown aria-hidden="true" className={`me-2 size-4 shrink-0 text-dim transition-transform ${open ? 'rotate-180' : ''}`} />
              </PersonRow>
              {open && (
                <li className="px-2 pb-3 pt-1">
                  {canAward(me, person) ? (
                    <AwardPicker
                      person={person}
                      onChanged={(awards) => {
                        setPeople((list) => list && list.map((one) => (one.id === person.id ? { ...one, awards } : one)));
                        engine.poke();
                      }}
                    />
                  ) : (
                    <p className="text-sm text-soft">لا تغيّر أوسمة من هم في رتبتك أو أعلى منها.</p>
                  )}
                </li>
              )}
            </Fragment>
          );
        })}
      </ul>
    </section>
  );
}
