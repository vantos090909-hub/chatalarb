import { useCallback, useEffect, useState } from 'react';
import { Ban, Check, Copy, Flag, MessageCircle, MessageSquareText, UserCheck, UserPlus } from 'lucide-react';
import { countryName } from '../../shared/countries';
import { can } from '../../shared/permissions';
import { AWARDS, canAward, RELATIONS, ROLE_LABELS, TITLES } from '../../shared/rules';
import { roomLabel, type Room } from '../../shared/rooms';
import type { Me, Person, PersonProfile } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import { dateText, momentText } from '../lib/dates';
import { colorOf } from '../lib/display';
import type { ChatEngine } from '../lib/engine';
import { profileLink } from '../lib/profileLink';
import { findRoom } from '../lib/rooms';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';
import { OwnerTitle } from '../ui/OwnerTitle';
import { Flag as CountryFlag, GenderSign, RoomBadge, sortAwards, TitleBadge, Name } from '../ui/PersonName';
import { AudioPlayer, PrivateImage } from './Attachment';
import { AwardPicker } from './Awards';
import { IgnoreDialog } from './Conversation';
import { ManageMember } from './ManageMember';
import { PersonRow } from './PersonRow';
import { ReportDialog } from './ReportDialog';
import { RoomActions } from './RoomActions';
import { seesStories } from './views';

interface Props {
  engine: ChatEngine;
  me: Me;
  person: Person;
  /** The room on screen, whose messages a report may include. */
  room: Room;
  onClose: () => void;
  onMessage: (person: Person) => void;
  onProfile: (person: Person) => void;
  onEdit: () => void;
  /** Opens this person's story on the wall, with its comments. */
  onStory: (person: Person) => void;
}

export function ProfileDialog({ engine, me, person, room, onClose, onMessage, onProfile, onEdit, onStory }: Props) {
  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [ignoring, setIgnoring] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { busy, error, run } = useAction();
  const mine = person.id === me.id;
  const canBefriend = can(me, 'friends') && person.role !== 'guest';

  const load = useCallback(async () => {
    try {
      setProfile(await get<PersonProfile>(`people/${person.id}`));
    } catch (cause) {
      setFailed(errorText(cause));
    }
  }, [person.id]);

  useEffect(() => void load(), [load]);

  const shown = profile ?? person;
  const befriend = (action: 'add' | 'remove') =>
    run(async () => {
      await post('friends', { person: person.id, action });
      await load();
      engine.poke();
    });

  if (reporting) return <ReportDialog person={person} room={room} onClose={() => setReporting(false)} />;
  if (ignoring) return <IgnoreDialog engine={engine} person={person} onClose={() => setIgnoring(false)} onDone={onClose} />;

  return (
    <Dialog title="الملف الشخصي" onClose={onClose}>
      <div className="flex items-center gap-4">
        <LevelStar person={shown} online={shown.online} className="size-20" />
        <div className="min-w-0">
          {shown.role === 'owner' ? (
            <OwnerTitle name={shown.name} color={shown.nameColor} className="text-[min(1.25rem,4.4vw)]" shine />
          ) : (
            <Name className="block text-xl font-bold leading-relaxed [overflow-wrap:anywhere]" color={colorOf(shown, shown.nameColor)}>{shown.name}</Name>
          )}
          <p className="mt-1 text-sm text-soft">
            <span className="text-gold">{ROLE_LABELS[shown.role]}</span>
            {` · المستوى ${shown.points}`}
            {shown.role !== 'guest' && ` · النقاط ${shown.points}`}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-soft">
            <GenderSign gender={shown.gender} />
            <CountryFlag country={shown.country} />
            {countryName(shown.country)}
            <TitleBadge person={shown} />
            <RoomBadge person={shown} />
          </p>
          {shown.awards.length > 0 && (
            <ul aria-label="التيجان والأوسمة" className="mt-1.5 flex flex-wrap gap-1">
              {sortAwards(shown.awards).map((id) => (
                <li key={id} className="inline-flex items-center gap-1 rounded-full border border-gold/50 px-2 text-xs leading-6 text-gold">
                  <span aria-hidden="true">{AWARDS[id].icon}</span>
                  {AWARDS[id].label}
                </li>
              ))}
            </ul>
          )}
          {profile?.title && profile.titleEndsAt && (
            <p className="mt-1 text-sm text-soft">
              لقب {TITLES[profile.title].label} حتى {dateText(profile.titleEndsAt)}
            </p>
          )}
          {profile?.roleEndsAt && (
            <p className="mt-1 text-sm text-soft">
              رتبة {ROLE_LABELS[profile.role]} حتى {dateText(profile.roleEndsAt)}
            </p>
          )}
        </div>
      </div>

      <ErrorLine>{failed ?? error}</ErrorLine>
      {!profile && !failed && <div role="status" aria-label="جارٍ التحميل" className="mt-5 h-20 animate-pulse rounded-xl bg-panel" />}

      {profile && (
        <div className="mt-5 space-y-5">
          {profile.story && (
            <section className="rounded-xl border border-gold/40 bg-panel p-3">
              <h3 className="mb-2 text-sm font-medium text-gold">ستوري اليوم</h3>
              {profile.story.mediaId && <PrivateImage mediaId={profile.story.mediaId} alt={`ستوري ${profile.name}`} />}
              {profile.story.text && <p className="mt-2 leading-relaxed [overflow-wrap:anywhere]">{profile.story.text}</p>}
              {seesStories(me) && (mine || me.role === 'owner' || profile.friendState === 'friends') && (
                <button type="button" onClick={() => onStory(person)} className="btn btn-quiet mt-3 w-full">
                  <MessageSquareText className="size-5" />
                  التعليقات
                </button>
              )}
            </section>
          )}
          {profile.song && (
            <section className="rounded-xl bg-panel p-3">
              <AudioPlayer wide key={profile.song.mediaId} mediaId={profile.song.mediaId} label={profile.song.title || 'أغنية الملف'} />
            </section>
          )}

          {!mine && (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => onMessage(person)} className="btn btn-main col-span-2">
                <MessageCircle className="size-5" />
                رسالة خاصة
              </button>
              {profile.ignored ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await post('ignored', { person: person.id, on: false });
                      await load();
                      engine.reload();
                    })
                  }
                  className="btn btn-quiet col-span-2"
                >
                  إلغاء التجاهل
                </button>
              ) : (
                <>
                  {canBefriend && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => befriend(profile.friendState === 'none' || profile.friendState === 'received' ? 'add' : 'remove')}
                      className="btn btn-quiet"
                    >
                      {profile.friendState === 'friends' ? <UserCheck className="size-5 text-teal" /> : <UserPlus className="size-5" />}
                      {{ none: 'إضافة صديق', received: 'قبول الصداقة', sent: 'إلغاء الطلب', friends: 'إزالة صديق' }[profile.friendState]}
                    </button>
                  )}
                  <button type="button" onClick={() => setIgnoring(true)} className={`btn btn-quiet ${canBefriend ? '' : 'col-span-2'}`}>
                    <Ban className="size-5" />
                    تجاهل
                  </button>
                </>
              )}
              <button type="button" onClick={() => setReporting(true)} className="btn btn-quiet col-span-2 !text-rose">
                <Flag className="size-5" />
                إبلاغ عن إساءة
              </button>
            </div>
          )}

          <AccountCard profile={profile} />
          <section>
            <h3 className="mb-1 text-sm font-medium text-gold">معلوماتي</h3>
            <p className={`whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere] ${profile.bio ? '' : 'text-sm text-soft'}`}>
              {profile.bio || (mine ? 'لم تكتب عن نفسك بعد.' : 'لم يُكتب شيء هنا بعد.')}
            </p>
            {mine && <button type="button" onClick={onEdit} className="btn btn-quiet mt-3 w-full">تعديل معلوماتي</button>}
          </section>

          <RoomActions engine={engine} me={me} person={profile} room={room} onChanged={load} />
          {canAward(me, profile) && (
            <section className="rounded-xl border border-line p-3">
              <h3 className="mb-2 text-sm font-medium text-gold">التيجان والأوسمة</h3>
              <AwardPicker person={profile} onChanged={async () => { await load(); engine.poke(); }} />
            </section>
          )}
          <ManageMember me={me} profile={profile} onChanged={async () => { await load(); engine.reload(); }} />

          {profile.role !== 'guest' && (
            <section>
              <h3 className="mb-1 text-sm font-medium text-gold">الأصدقاء</h3>
              {profile.friends === null && <p className="text-sm text-soft">{can(me, 'seeFriends') ? 'أخفى هذا العضو قائمة أصدقائه.' : 'قوائم الأصدقاء للأعضاء.'}</p>}
              {profile.friends?.length === 0 && <p className="text-sm text-soft">لا أصدقاء بعد.</p>}
              <ul className="-mx-2">
                {profile.friends?.map((friend) => <PersonRow key={friend.id} person={friend} onOpen={onProfile} />)}
              </ul>
            </section>
          )}
        </div>
      )}
    </Dialog>
  );
}

const UNSAID = 'لم يُذكر';

/** The facts of an account, with its number and the link that opens this profile. */
function AccountCard({ profile }: { profile: PersonProfile }) {
  const room = findRoom(profile.roomId);
  const facts: [string, string | undefined][] = [
    ['العمر', profile.age ? `${profile.age} سنة` : UNSAID],
    ['الجنس', profile.gender ? { male: 'ذكر', female: 'أنثى' }[profile.gender] : UNSAID],
    ['العلاقة', profile.relation ? RELATIONS[profile.relation] : UNSAID],
    ['البلد', profile.country ? countryName(profile.country) : UNSAID],
    ['تاريخ الانضمام', dateText(profile.joinedAt)],
    ['الغرفة الحالية', room ? roomLabel(room) : profile.online ? 'خارج الغرف' : 'غير متصل'],
    ['آخر تواجد', profile.online && !profile.away ? 'متصل الآن' : momentText(profile.lastSeenAt)],
  ];
  return (
    <section>
      <h3 className="mb-1 text-sm font-medium text-gold">بطاقة الحساب</h3>
      <dl className="divide-y divide-line rounded-xl border border-line px-3 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="shrink-0 text-soft">{label}</dt>
            <dd className="text-end">{value}</dd>
          </div>
        ))}
        <CopyRow label="رقم ID" value={String(profile.no)} />
        <CopyRow label="رابط الملف" value={profileLink(profile.no)} />
      </dl>
    </section>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  return (
    <div className="flex items-center gap-2 py-0.5">
      <dt className="shrink-0 text-soft">{label}</dt>
      <dd dir="ltr" className="min-w-0 flex-1 select-all truncate text-right">{value.replace(/^https?:\/\//, '')}</dd>
      <button
        type="button"
        aria-label={`نسخ ${label}`}
        onClick={() =>
          navigator.clipboard
            .writeText(value)
            .then(() => setState('copied'))
            .catch(() => setState('failed'))
        }
        className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-1.5 text-teal hover:bg-raise"
      >
        {state === 'copied' ? <Check className="size-4" /> : <Copy className="size-4" />}
        <span role="status">{{ idle: 'نسخ', copied: 'نُسخ', failed: 'تعذّر' }[state]}</span>
      </button>
    </div>
  );
}
