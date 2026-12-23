import { useState, type FormEvent, type ReactNode } from 'react';
import { CONTACT_MAX, FRIENDS_LEVEL, GUEST_HOURS, NEW_MEMBER_POINTS, RENAME_LEVEL, ROOM_MEDIA_LEVEL } from '../../shared/rules';
import type { Announcement } from '../../shared/types';
import { post } from '../lib/api';
import { momentText } from '../lib/dates';
import { useData } from '../lib/useData';
import { ErrorLine, useAction } from '../ui/Dialog';
import { EmptyNote } from './PersonRow';

/** What the administration has announced lately. */
export function News({ current }: { current: string | null }) {
  const { data, error } = useData<{ news: Announcement[] }>('news', current);
  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  return (
    <>
      {data.news.length === 0 && <EmptyNote>لا أخبار بعد. إعلانات الإدارة تظهر هنا.</EmptyNote>}
      <ul className="space-y-2 py-1">
        {data.news.map(({ id, text, author, createdAt }) => (
          <li key={id} className="rounded-xl border border-line bg-panel p-3">
            <p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{text}</p>
            <p className="mt-1 text-xs text-soft">
              <bdi>{author}</bdi> · {momentText(createdAt)}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

export function ContactForm() {
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    setSent(false);
    void run(async () => {
      await post('contacts', { text });
      setText('');
      setSent(true);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3 px-2 py-2">
      <label className="flex flex-col gap-2 text-sm leading-relaxed text-soft">
        اكتب للمالك سؤالاً أو اقتراحاً أو مشكلة. يصلك الرد في الإشعارات.
        <textarea rows={5} required value={text} maxLength={CONTACT_MAX} onChange={(event) => setText(event.target.value)} className="field resize-none" />
      </label>
      <button type="submit" disabled={busy || !text.trim()} className="btn btn-main w-full">إرسال</button>
      {sent && <p role="status" className="text-sm text-teal">وصلت رسالتك إلى المالك.</p>}
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h3 className="mb-1 font-bold text-gold">{title}</h3>
    <div className="space-y-1 text-soft">{children}</div>
  </section>
);

export const Perks = () => (
  <div className="space-y-5 px-2 py-2 leading-relaxed">
    <Part title="المستوى هو رصيد نقاطك">
      <p>10 نقاط تعني المستوى 10. تصلك النقاط من المالك، أو من أدمن غرفة مستأجرة وأنت في غرفته.</p>
    </Part>
    <Part title="الزائر">
      <p>الغرف العامة، والكتابة والصوت في الخاص.</p>
    </Part>
    <Part title={`المستوى ${NEW_MEMBER_POINTS}، عند إنشاء الحساب`}>
      <p>اسم وحساب محفوظان، وألوان للاسم والكتابة، وصور وفيديو في الخاص.</p>
      <p>إضافة الأصدقاء، من المستوى {FRIENDS_LEVEL} وما فوق.</p>
    </Part>
    <Part title={`المستوى ${RENAME_LEVEL}`}>
      <p>تعديل الاسم مقابل نقطة واحدة.</p>
      <p>الصورة الشخصية والسيرة والستوري.</p>
    </Part>
    <Part title={`المستوى ${ROOM_MEDIA_LEVEL}`}>
      <p>الصور والرسائل الصوتية في الغرف.</p>
    </Part>
    <Part title="VIP والألقاب الملكية">
      <p>يمنحها المالك لمدة محددة: كل المزايا السابقة، وصالة VIP، وأغنية في الملف، ودخول معلن إلى الغرف.</p>
    </Part>
    <Part title="مستأجر الغرفة">
      <p>يدير غرفته حتى نهاية التأجير: لونها وخلفيتها، وتثبيت الرسائل، والكتم والطرد، ومنح نقاط ضمن حد يومي.</p>
    </Part>
  </div>
);

export const Privacy = () => (
  <div className="space-y-5 px-2 py-2 leading-relaxed">
    <Part title="الزائر">
      <p>اسمه مؤقت. يُحذف هو ورسائله وملفاته بعد {GUEST_HOURS / 24} أيام من آخر زيارة، إلا إن كان عليه بلاغ مفتوح فحتى يُغلق.</p>
    </Part>
    <Part title="العضو">
      <p>حسابه ونقاطه ورتبته محفوظة دائماً، ولا يشملها الحذف التلقائي.</p>
    </Part>
    <Part title="الخاص">
      <p>لا يرى المحادثة غير طرفيها. إن أُرسل بلاغ منها، تصل آخر الرسائل إلى الإدارة مع البلاغ.</p>
      <p>يمكنك حذف المحادثة عند الطرفين، أو إغلاق الخاص، أو تعطيل الوسائط، أو تجاهل أي شخص.</p>
    </Part>
    <Part title="ما يراه الآخرون">
      <p>اسمك ومستواك وعلمك وجنسك إن اخترتهما، وصورتك وسيرتك والستوري. قائمة أصدقائك يمكنك إخفاؤها.</p>
    </Part>
  </div>
);
