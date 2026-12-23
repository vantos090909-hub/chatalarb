import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { COUNTRIES } from '../../shared/countries';
import { ROOMS } from '../../shared/rooms';
import { NEW_MEMBER_DAYS, ROLE_LABELS } from '../../shared/rules';
import type { FoundPerson, Person } from '../../shared/types';
import { errorText, get } from '../lib/api';
import { ErrorLine } from '../ui/Dialog';
import { placeText } from './Directory';
import { EmptyNote, PersonRow } from './PersonRow';

const NOTHING = { q: '', room: '', country: '', gender: '', age: '' };
type Filters = typeof NOTHING;

/** Finds anyone in the chat by name, room, country, gender or how new they are, while typing. */
export function PeopleSearch({ onProfile }: { onProfile: (person: Person) => void }) {
  const [filters, setFilters] = useState<Filters>(NOTHING);
  const [found, setFound] = useState<FoundPerson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wanted = Object.entries(filters)
    .map(([key, value]) => [key, value.trim()])
    .filter(([, value]) => value);
  const query = new URLSearchParams(wanted).toString();

  useEffect(() => {
    if (!query) {
      setFound(null);
      setError(null);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const result = await get<{ people: FoundPerson[] }>(`search?${query}`);
        if (!current) return;
        setFound(result.people);
        setError(null);
      } catch (cause) {
        if (current) setError(errorText(cause));
      }
    }, 200);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const set = (change: Partial<Filters>) => setFilters({ ...filters, ...change });
  const choice = (key: keyof Filters, label: string, options: ReactNode) => (
    <select value={filters[key]} aria-label={label} onChange={(event) => set({ [key]: event.target.value })} className="field !py-2 text-sm">
      {options}
    </select>
  );

  return (
    <>
      <div className="space-y-2 pb-2">
        <div className="relative">
          <Search aria-hidden="true" className="absolute start-3 top-1/2 size-4 -translate-y-1/2 text-dim" />
          <input type="search" value={filters.q} onChange={(event) => set({ q: event.target.value })} placeholder="ابحث بالاسم" aria-label="بحث عن عضو بالاسم" className="field !ps-9" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          {choice('room', 'الغرفة', <>
            <option value="">كل الغرف</option>
            {ROOMS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </>)}
          {choice('country', 'البلد', <>
            <option value="">كل البلدان</option>
            {COUNTRIES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
          </>)}
          {choice('gender', 'الجنس', <>
            <option value="">كل الأجناس</option>
            <option value="male">ذكور</option>
            <option value="female">إناث</option>
            <option value="neutral">محايد</option>
          </>)}
          {choice('age', 'جديد أو قديم', <>
            <option value="">الجدد والقدامى</option>
            <option value="new">جدد، خلال {NEW_MEMBER_DAYS} أيام</option>
            <option value="old">قدامى</option>
          </>)}
        </div>
        {query && (
          <button type="button" onClick={() => setFilters(NOTHING)} className="min-h-9 px-2 text-sm text-teal underline underline-offset-4">
            مسح البحث
          </button>
        )}
      </div>
      <ErrorLine>{error}</ErrorLine>
      {!query && <EmptyNote>اكتب اسماً أو اختر غرفة أو بلداً أو جنساً، ويمكنك جمعها معاً.</EmptyNote>}
      {found?.length === 0 && <EmptyNote>{filters.room ? 'لا أحد بهذه المواصفات في الغرفة الآن.' : 'لا أحد بهذه المواصفات.'}</EmptyNote>}
      <ul aria-live="polite">
        {found?.map((entry) => (
          <PersonRow key={entry.person.id} person={entry.person} detail={`${ROLE_LABELS[entry.person.role]} · ${placeText(entry)}`} onOpen={onProfile} />
        ))}
      </ul>
    </>
  );
}
