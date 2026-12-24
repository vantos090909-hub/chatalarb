import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ImagePlus, Music4, Paintbrush, Pencil, ShieldCheck, SlidersHorizontal, Trash2, UserRound } from 'lucide-react';
import type { EntryOption } from '../auth/EntryScreen';
import { BIO_MAX, canDecorateProfile, canHaveSong, MEDIA_TYPES, PROFILE_LEVEL, SONG_TITLE_MAX, STORY_MAX } from '../../shared/rules';
import type { Me, Person, PersonProfile } from '../../shared/types';
import { errorText, get, post } from '../lib/api';
import { display } from '../lib/display';
import type { ChatEngine } from '../lib/engine';
import { checkFile, prepareAvatar, prepareImage, upload } from '../lib/media';
import { Badge } from '../ui/Badge';
import { Dialog, ErrorLine, useAction } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';
import { Switch } from '../ui/Switch';
import { InstallButton } from '../ui/InstallButton';
import { AppearanceSettings } from './AppearanceSettings';
import { AudioPlayer, PrivateImage } from './Attachment';
import { OperationsLog } from './OperationsLog';
import { OwnerEmail } from './OwnerEmail';
import { PersonRow } from './PersonRow';

const TABS = { general: 'عام', privacy: 'الخصوصية', account: 'حسابي' };
export type SettingsTab = keyof typeof TABS;

interface Props {
  engine: ChatEngine;
  me: Me;
  tab: SettingsTab;
  /** Reports and contact messages nobody has dealt with. */
  waiting: number;
  onTab: (tab: SettingsTab) => void;
  onClose: () => void;
  onProfile: (person: Person) => void;
  onRename: () => void;
  /** Absent for whoever may not change the room, run it, or see the control panel. */
  onStyle?: () => void;
  onRoom?: () => void;
  onAdmin?: () => void;
  onLeave: (next: EntryOption | null) => void;
}

/** Every option behind the bottom button, in three tabs. All stay loaded, so nothing half written is lost between them. */
export function SettingsDialog({ engine, me, tab, waiting, onTab, onClose, onProfile, onRename, onStyle, onRoom, onAdmin, onLeave }: Props) {
  const { busy, error, run } = useAction();
  const set = (change: Parameters<ChatEngine['saveSettings']>[0]) => run(() => engine.saveSettings(change));
  const guest = me.role === 'guest';
  const page = (id: SettingsTab, children: ReactNode) => (
    <div role="tabpanel" id={`settings-${id}`} aria-labelledby={`settings-tab-${id}`} hidden={tab !== id} className="space-y-5">
      {children}
    </div>
  );
  const shortcut = (label: string, Icon: typeof Pencil, act: (() => void) | undefined, badge?: ReactNode) =>
    act && (
      <button type="button" onClick={act} className="btn btn-quiet !min-h-10 !px-2.5 text-sm">
        <Icon aria-hidden="true" className="size-4.5 shrink-0 text-gold" />
        {label}
        {badge}
      </button>
    );

  return (
    <Dialog title="الخيارات" onClose={onClose}>
      <div role="tablist" aria-label="أقسام الخيارات" className="-mt-1.5 mb-4 grid grid-cols-3 gap-1 rounded-xl bg-night p-1">
        {(Object.keys(TABS) as SettingsTab[]).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`settings-tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`settings-${id}`}
            onClick={() => onTab(id)}
            className={`min-h-9 rounded-lg text-sm font-medium ${tab === id ? 'bg-gold-deep text-gold' : 'text-soft hover:bg-raise'}`}
          >
            {TABS[id]}
          </button>
        ))}
      </div>
      <ErrorLine>{error}</ErrorLine>

      {page('general', <>
        {(onAdmin || onRoom || onStyle) && (
          <div className="flex flex-wrap gap-2 *:flex-auto">
            {shortcut('لوحة التحكم', ShieldCheck, onAdmin, waiting > 0 && <Badge urgent count={waiting} />)}
            {shortcut('لوحة الغرفة', SlidersHorizontal, onRoom)}
            {shortcut('تخصيص الغرفة', Paintbrush, onStyle)}
          </div>
        )}
        <AppearanceSettings me={me} busy={busy} onChange={set} onSignUp={() => onLeave('signUp')} />
        <InstallButton />
      </>)}

      {page('privacy', <>
        <section>
          <Switch
            label="إغلاق الخاص"
            hint="لا يستطيع أحد مراسلتك، ولا تراسل أحداً حتى تفتحه."
            on={me.dmClosed}
            disabled={busy}
            onChange={(on) => set({ dmClosed: on })}
          />
          <Switch
            label="تعطيل الوسائط في الخاص"
            hint="تبقى الكتابة فقط: بلا صور ولا فيديو ولا صوت."
            on={me.blockMedia}
            disabled={busy}
            onChange={(on) => set({ blockMedia: on })}
          />
          {!guest && (
            <Switch
              label="إخفاء الأصدقاء"
              hint="لا يرى أحد غيرك قائمة أصدقائك في ملفك."
              on={me.hideFriends}
              disabled={busy}
              onChange={(on) => set({ hideFriends: on })}
            />
          )}
        </section>
        <Ignored engine={engine} onProfile={onProfile} />
      </>)}

      {page('account', guest ? (
        <section>
          <p className="text-sm leading-relaxed text-soft">
            أنت زائر: {display().guestsExpire ? 'اسمك مؤقت ويُحذف بعد 3 أيام من آخر زيارة.' : 'اسمك مؤقت ويبقى على هذا المتصفح فقط.'} الحساب محفوظ دائماً، وتزيد معه المزايا.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => onLeave('signUp')} className="btn btn-main flex-1">إنشاء حساب</button>
            <button type="button" onClick={() => onLeave('member')} className="btn btn-quiet flex-1">دخول الأعضاء</button>
          </div>
        </section>
      ) : <>
        <button type="button" onClick={onRename} className="btn btn-quiet w-full">
          <Pencil aria-hidden="true" className="size-4.5 text-gold" />
          تعديل الاسم
        </button>
        <ProfileEditor engine={engine} me={me} />
        {me.role === 'owner' && (
          <section>
            <Heading>بريد المالك</Heading>
            <OwnerEmail />
          </section>
        )}
        <section>
          <Heading>سجل نقاطي</Heading>
          <History myId={me.id} />
        </section>
      </>)}
    </Dialog>
  );
}

/** Loads only when asked for: most visits to the settings do not need it. */
function History({ myId }: { myId: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <OperationsLog myId={myId} />;
  return (
    <button type="button" onClick={() => setOpen(true)} className="btn btn-quiet w-full">
      عرض النقاط والهدايا والاشتراكات
    </button>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h3 className="mb-2 text-sm font-medium text-gold">{children}</h3>;

function ProfileEditor({ engine, me }: { engine: ChatEngine; me: Me }) {
  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [bio, setBio] = useState('');
  const [songTitle, setSongTitle] = useState('');
  const [storyText, setStoryText] = useState('');
  const [storyImage, setStoryImage] = useState<File | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const songInput = useRef<HTMLInputElement>(null);
  const storyInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);
  const allowed = canDecorateProfile(me);
  const { songs, stories } = display().features;
  const songAllowed = canHaveSong(me) && (songs || me.role === 'owner');
  const storyAllowed = allowed && (stories || me.role === 'owner');

  useEffect(() => {
    let current = true;
    get<PersonProfile>(`people/${me.id}`)
      .then((loaded) => {
        if (!current) return;
        setProfile(loaded);
        setBio(loaded.bio);
      })
      .catch((cause) => current && setFailed(errorText(cause)));
    return () => {
      current = false;
    };
  }, [me.id]);

  const save = (message: string, body: () => Promise<Record<string, unknown>>) =>
    run(async () => {
      setSaved(null);
      const change = await body();
      setProfile(await post<PersonProfile>('me/profile', change));
      if ('song' in change) setSongTitle('');
      if ('story' in change) {
        setStoryText('');
        setStoryImage(null);
      }
      if (change.bio === '') setBio('');
      if ('avatar' in change) engine.poke();
      setSaved(message);
    });

  if (failed) return <ErrorLine>{failed}</ErrorLine>;
  if (!profile) return <div role="status" aria-label="جارٍ التحميل" className="h-24 animate-pulse rounded-xl bg-panel" />;

  return (
    <section className="space-y-5">
      <div>
        <Heading>الملف الشخصي</Heading>
        {!allowed && (
          <p className="text-sm leading-relaxed text-soft">
            الصورة والسيرة والستوري تُفتح عند المستوى {PROFILE_LEVEL}، وللعضو المميز والألقاب والمشرفين. مستواك الآن {me.points}.
          </p>
        )}
      </div>

      {(allowed || profile.avatarId) && (
        <div className="flex items-center gap-4">
          <LevelStar person={profile} className="size-16" />
          <div className="flex min-w-0 flex-1 gap-2">
            {allowed && (
              <button type="button" disabled={busy} onClick={() => avatarInput.current?.click()} className="btn btn-quiet min-w-0 flex-1">
                <UserRound className="size-5 shrink-0" />
                {profile.avatarId ? 'تغيير الصورة' : 'إضافة صورة شخصية'}
              </button>
            )}
            {profile.avatarId && (
              <button type="button" disabled={busy} onClick={() => save('حُذفت الصورة.', async () => ({ avatar: null }))} aria-label="حذف الصورة الشخصية" className="icon-btn">
                <Trash2 className="size-5" />
              </button>
            )}
          </div>
          <input
            ref={avatarInput}
            type="file"
            hidden
            aria-label="ملف الصورة الشخصية"
            accept={MEDIA_TYPES.image.join(',')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void save('حُفظت الصورة.', async () => ({ avatar: await upload(await prepareAvatar(file), 'avatar') }));
            }}
          />
        </div>
      )}

      {(allowed || profile.bio) && (
        <div>
          <label className="flex flex-col gap-1.5 text-sm text-soft">
            السيرة الذاتية
            <textarea rows={3} value={bio} readOnly={!allowed} maxLength={BIO_MAX} onChange={(e) => setBio(e.target.value)} className="field resize-none" />
          </label>
          {allowed ? (
            <button type="button" disabled={busy || bio.trim() === profile.bio} onClick={() => save('حُفظت السيرة.', async () => ({ bio }))} className="btn btn-quiet mt-2 w-full">
              حفظ السيرة
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => save('حُذفت السيرة.', async () => ({ bio: '' }))} className="btn btn-quiet mt-2 w-full">
              حذف السيرة
            </button>
          )}
        </div>
      )}

      {profile.song && (
        <div className="flex items-center gap-2 rounded-xl bg-panel p-3">
          <div className="min-w-0 flex-1">
            <AudioPlayer wide key={profile.song.mediaId} mediaId={profile.song.mediaId} label={profile.song.title || 'أغنية الملف'} />
          </div>
          <button type="button" disabled={busy} onClick={() => save('حُذفت الأغنية.', async () => ({ song: null }))} aria-label="حذف الأغنية" className="icon-btn">
            <Trash2 className="size-5" />
          </button>
        </div>
      )}
      {songAllowed && (
        <div>
          <label className="flex flex-col gap-1.5 text-sm text-soft">
            اسم الأغنية (اختياري)
            <input value={songTitle} maxLength={SONG_TITLE_MAX} onChange={(e) => setSongTitle(e.target.value)} className="field" />
          </label>
          <button type="button" disabled={busy} onClick={() => songInput.current?.click()} className="btn btn-quiet mt-2 w-full">
            <Music4 className="size-5" />
            {profile.song ? 'استبدال الأغنية' : 'رفع أغنية (حتى 10 ميغابايت)'}
          </button>
          <input
            ref={songInput}
            type="file"
            hidden
            accept={MEDIA_TYPES.audio.join(',')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              const title = songTitle.trim() || file.name.replace(/\.[^.]+$/, '').slice(0, SONG_TITLE_MAX);
              void save('أُضيفت الأغنية.', async () => ({ song: { mediaId: await upload(file, 'song'), title } }));
            }}
          />
        </div>
      )}

      {profile.story && (
        <div className="rounded-xl border border-gold/40 bg-panel p-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm text-gold">الستوري الحالي</h4>
            <button type="button" disabled={busy} onClick={() => save('حُذف الستوري.', async () => ({ story: null }))} aria-label="حذف الستوري" className="icon-btn">
              <Trash2 className="size-5" />
            </button>
          </div>
          {profile.story.mediaId && <PrivateImage mediaId={profile.story.mediaId} alt="صورة الستوري" />}
          {profile.story.text && <p className="mt-2 [overflow-wrap:anywhere]">{profile.story.text}</p>}
        </div>
      )}
      {storyAllowed && (
        <div>
          <label className="flex flex-col gap-1.5 text-sm text-soft">
            ستوري جديد، يختفي بعد 24 ساعة
            <textarea rows={2} value={storyText} maxLength={STORY_MAX} onChange={(e) => setStoryText(e.target.value)} className="field resize-none" />
          </label>
          <div className="mt-2 flex gap-2">
            <button type="button" disabled={busy} onClick={() => storyInput.current?.click()} className="btn btn-quiet min-w-0 flex-1">
              <ImagePlus className="size-5 shrink-0" />
              <span className="truncate">{storyImage ? storyImage.name : 'إضافة صورة'}</span>
            </button>
            <button
              type="button"
              disabled={busy || (!storyText.trim() && !storyImage)}
              onClick={() =>
                save('نُشر الستوري.', async () => {
                  let mediaId: string | undefined;
                  if (storyImage) {
                    const image = await prepareImage(storyImage);
                    checkFile(image);
                    mediaId = await upload(image, 'story');
                  }
                  return { story: { text: storyText, mediaId } };
                })
              }
              className="btn btn-main flex-1"
            >
              نشر
            </button>
          </div>
          <input
            ref={storyInput}
            type="file"
            hidden
            accept={MEDIA_TYPES.image.join(',')}
            onChange={(event) => {
              setStoryImage(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
          />
        </div>
      )}
      {busy && <p role="status" className="text-sm text-soft">جارٍ الحفظ…</p>}
      {saved && !busy && !error && <p role="status" className="text-sm text-teal">{saved}</p>}
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}

function Ignored({ engine, onProfile }: { engine: ChatEngine; onProfile: (person: Person) => void }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  useEffect(() => {
    get<{ people: Person[] }>('ignored')
      .then((data) => setPeople(data.people))
      .catch((cause) => setFailed(errorText(cause)));
  }, []);

  return (
    <section>
      <Heading>المتجاهَلون</Heading>
      <ErrorLine>{failed ?? error}</ErrorLine>
      {people?.length === 0 && <p className="text-sm text-soft">لا تتجاهل أحداً.</p>}
      <ul className="-mx-2">
        {people?.map((person) => (
          <PersonRow key={person.id} person={person} onOpen={onProfile}>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await post('ignored', { person: person.id, on: false });
                  setPeople((list) => list && list.filter((entry) => entry.id !== person.id));
                  engine.reload();
                })
              }
              className="min-h-11 px-2 text-sm text-teal underline underline-offset-4"
            >
              إلغاء التجاهل
            </button>
          </PersonRow>
        ))}
      </ul>
    </section>
  );
}
