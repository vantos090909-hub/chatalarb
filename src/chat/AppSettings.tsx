import { useRef, useState } from 'react';
import { ImagePlus, RotateCcw } from 'lucide-react';
import { APP_NAME_MAX, DEFAULT_APP, iconUrl, type AppIdentity } from '../../shared/app';
import { MEDIA_TYPES } from '../../shared/rules';
import { post } from '../lib/api';
import { checkFile, prepareIcons, upload } from '../lib/media';
import { setApp, useApp } from '../lib/site';
import { ErrorLine, useAction } from '../ui/Dialog';
import { Switch } from '../ui/Switch';

type Change = { name?: string; icons?: AppIdentity['icons']; splash?: boolean };

/** The name and icon of the chat everywhere, and the map it opens with. For owners. */
export function AppSettings() {
  const saved = useApp();
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { busy, error, run } = useAction();
  const name = draft ?? saved.name;

  const save = (done: string, change: () => Promise<Change>) =>
    run(async () => {
      setNote(null);
      setApp((await post<{ app: AppIdentity }>('app', await change())).app);
      setNote(done);
    });

  return (
    <section className="space-y-5 px-2">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save('حُفظ الاسم.', async () => ({ name })).then(() => setDraft(null));
        }}
        className="space-y-2"
      >
        <label className="block text-sm font-medium">
          اسم التطبيق
          <input value={name} required maxLength={APP_NAME_MAX} onChange={(event) => setDraft(event.target.value)} className="field mt-1" />
        </label>
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !name.trim() || name.trim() === saved.name} className="btn btn-main flex-1">حفظ الاسم</button>
          {saved.name !== DEFAULT_APP.name && (
            <button type="button" disabled={busy} onClick={() => save('عاد الاسم الأصلي.', async () => ({ name: DEFAULT_APP.name })).then(() => setDraft(null))} className="btn btn-quiet">
              الاسم الأصلي
            </button>
          )}
        </div>
      </form>

      <div className="space-y-2">
        <h3 className="text-sm font-medium">الأيقونة</h3>
        <div className="flex items-center gap-4">
          <img src={saved.icons ? iconUrl(saved.icons.any192) : '/icons/icon-192.png'} alt="الأيقونة كاملة" className="size-16 rounded-xl" />
          <img src={saved.icons ? iconUrl(saved.icons.maskable512) : '/icons/maskable-192.png'} alt="الأيقونة كما يقصّها الهاتف" className="size-16 rounded-full" />
          <p className="min-w-0 flex-1 text-sm leading-relaxed text-soft">كاملةً، ثم كما تقصّها شاشة الهاتف.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => picker.current?.click()} className="btn btn-quiet min-w-0 flex-1">
            <ImagePlus className="size-5 shrink-0" />
            تغيير الأيقونة
          </button>
          {saved.icons && (
            <button type="button" disabled={busy} title="الأيقونة الأصلية" aria-label="الأيقونة الأصلية" onClick={() => save('عادت الأيقونة الأصلية.', async () => ({ icons: null }))} className="icon-btn">
              <RotateCcw className="size-5" />
            </button>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          hidden
          aria-label="ملف الأيقونة"
          accept={MEDIA_TYPES.image.join(',')}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            void save('حُفظت الأيقونة.', async () => {
              const pictures = await prepareIcons(file);
              Object.values(pictures).forEach(checkFile);
              const [any512, any192, maskable512] = await Promise.all(
                [pictures.any512, pictures.any192, pictures.maskable512].map((picture) => upload(picture, 'icon'))
              );
              return { icons: { any512, any192, maskable512 } };
            });
          }}
        />
      </div>

      <Switch
        label="خريطة الوطن العربي عند الفتح"
        hint="تظهر ثانية واحدة مع اسم التطبيق."
        on={saved.splash}
        disabled={busy}
        onChange={(splash) => save(splash ? 'الخريطة تعمل.' : 'أُوقفت الخريطة.', async () => ({ splash }))}
      />

      {busy && <p role="status" className="text-sm text-soft">جارٍ الحفظ…</p>}
      {note && !busy && <p role="status" className="text-sm text-gold">{note}</p>}
      <ErrorLine>{error}</ErrorLine>
      <p className="text-sm leading-relaxed text-soft">
        يتغير الاسم والأيقونة داخل الشات فوراً عند الجميع. ومن يثبّت التطبيق من الآن يأخذهما مباشرة. أما الهواتف التي ثبّتته من قبل فيحدّث أندرويد أيقونتها بنفسه، وقد يتأخر يوماً أو أكثر، وعلى الآيفون يلزم حذف التطبيق وتثبيته من جديد.
      </p>
    </section>
  );
}
