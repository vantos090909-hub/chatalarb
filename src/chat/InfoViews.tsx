import { useState, type FormEvent, type ReactNode } from 'react';
import { CONTACT_MAX, DIAMOND_LEVEL, FRESH_LEVEL, FRESH_SECONDS, GUEST_HOURS, NEW_MEMBER_POINTS, RENAME_LEVEL } from '../../shared/rules';
import { post } from '../lib/api';
import { display } from '../lib/display';
import { ErrorLine, useAction } from '../ui/Dialog';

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

export function Perks() {
  const { mediaLevel, features } = display();
  return (
    <div className="space-y-5 px-2 py-2 leading-relaxed">
      <Part title="المستوى هو رصيد نقاطك">
        <p>10 نقاط تعني المستوى 10. تصلك النقاط من الإدارة، أو من مستأجر غرفة وأنت في غرفته.</p>
        <p>يستطيع المالك إيقاف أي ميزة أو تشغيلها، فقد يختلف ما تراه عمّا هنا.</p>
      </Part>
      <Part title="الزائر">
        <p>الغرف العامة والمحادثات الخاصة، بما يسمح به المالك للزوار. مزايا المستويات للأعضاء المسجلين فقط.</p>
      </Part>
      <Part title={`المستوى ${NEW_MEMBER_POINTS}، عند إنشاء الحساب`}>
        <p>اسم وحساب محفوظان، وألوان للاسم والكتابة، ووسائط في الخاص.</p>
        <p>إضافة الأصدقاء ومحادثتهم في الخاص، والتعليق على ستورياتهم.</p>
      </Part>
      {features.roomMedia && (
        <Part title={mediaLevel > 0 ? `المستوى ${mediaLevel}` : 'كل الأعضاء'}>
          <p>الصور والفيديو والرسائل الصوتية في الغرف.</p>
        </Part>
      )}
      <Part title={`المستوى ${RENAME_LEVEL}`}>
        <p>تعديل الاسم مقابل نقطة واحدة.</p>
        <p>الصورة الشخصية والسيرة والستوري.</p>
      </Part>
      <Part title={`المستوى ${DIAMOND_LEVEL}`}>
        <p>ألماسة بجانب الاسم.</p>
        {features.fresh && <p>من المستوى {FRESH_LEVEL + 1} تدخل الشات فوراً، بلا انتظار {FRESH_SECONDS} ثانية عند كل فتح.</p>}
      </Part>
      <Part title="العضو المميز والألقاب الملكية">
        <p>يمنحها المالك: كل المزايا السابقة بأي مستوى، وصالة المميزين، وأغنية في الملف، ودخول معلن إلى الغرف.</p>
      </Part>
      <Part title="إطارات الصورة">
        <p>لكل رتبة ولقب إطار بلونه يظهر تلقائياً: العضو المميز والمشرف والأدمن والمستشار والألقاب الملكية.</p>
        <p>وفوقها إطارات متحركة يمنحها المالك بيده: النسر والوردة والذهب والألماس والنار، ومعها دخول معلن إلى الغرف. إطار الأسد للمالك وحده.</p>
      </Part>
      <Part title="مستأجر الغرفة">
        <p>يدير غرفته حتى نهاية التأجير: اسمها ولونها وخلفيتها وكلمة سرها بحسب ما يسمح به المالك، وتثبيت الرسائل، وإشعار عام لغرفته، والكتم والطرد، ومنح نقاط ضمن حد يومي.</p>
      </Part>
    </div>
  );
}

export const Privacy = () => (
  <div className="space-y-5 px-2 py-2 leading-relaxed">
    <Part title="الزائر">
      <p>
        {display().guestsExpire
          ? `اسمه مؤقت. يُحذف هو ورسائله وملفاته بعد ${GUEST_HOURS / 24} أيام من آخر زيارة، إلا إن كان عليه بلاغ مفتوح فحتى يُغلق.`
          : 'اسمه مؤقت، ولا يعود إليه إلا من المتصفح نفسه. الحذف التلقائي متوقف الآن.'}
      </p>
    </Part>
    <Part title="العضو">
      <p>حسابه ونقاطه ورتبته محفوظة دائماً، ولا يشملها الحذف التلقائي.</p>
    </Part>
    <Part title="الخاص">
      <p>لا يرى المحادثة غير طرفيها ومالك الموقع. يستطيع المالك وحده مراجعة المحادثات الخاصة ووسائطها وحذفها لمنع الإساءة، وتُسجَّل كل مراجعة. لا تراها بقية الإدارة ولا مستأجرو الغرف.</p>
      <p>إن أُرسل بلاغ منها، تصل آخر الرسائل إلى الإدارة مع البلاغ.</p>
      <p>يمكنك حذف المحادثة عند الطرفين، أو إغلاق الخاص، أو تعطيل الوسائط، أو تجاهل أي شخص.</p>
    </Part>
    <Part title="العرض لمرة واحدة">
      <p>يفتح المستقبل الملف مرة واحدة ثم يُحذف من الشات. يستطيع المالك رؤيته قبل أن يُفتح.</p>
      <p>يظهر اسم من يفتحه فوق الصورة، وتُخفى إن غادر الشاشة. لا يستطيع أي موقع منع تصوير الشاشة تماماً، فلا ترسل ما تخشى انتشاره.</p>
    </Part>
    <Part title="عنوان الاتصال">
      <p>يُحفظ آخر عنوان IP دخلت منه، ولا يراه إلا المالك ومن يسمح له بالحظر. يُستخدم لحظر المسيئين.</p>
    </Part>
    {display().features.voice && (
      <Part title="البث الصوتي المباشر">
        <p>ينتقل الصوت مباشرة بين أجهزة الحاضرين ولا يُسجَّل في الموقع. لذلك قد يعرف حاضر آخر عنوان IP الخاص بك بأدوات تقنية. إن لم ترد ذلك فلا تدخل البث.</p>
        <p>يستخدم متصفحك خدمتي Google وCloudflare ليعرف عنوانه فقط، ولا يمر الصوت بهما.</p>
      </Part>
    )}
    <Part title="الستوري والتعليقات">
      <p>يرى أصدقاؤك والمالك التعليقات على ستوريك وأسماء كاتبيها. تستطيع حذف أي تعليق على ستوريك، ويستطيع الكاتب حذف تعليقه، والمالك حذف أي تعليق.</p>
      <p>تُحذف التعليقات مع الستوري: بعد 24 ساعة، أو حين تحذفه أو تنشر غيره.</p>
    </Part>
    <Part title="السجل">
      <p>يُحفظ ما تفعله الإدارة وما يمنعه Superbot في سجل يراه المالك ومن يسمح له، وفيه أول الرسالة الممنوعة.</p>
    </Part>
    <Part title="ما يراه الآخرون">
      <p>اسمك ومستواك ورقم حسابك وتاريخ انضمامك وآخر تواجدك والغرفة التي أنت فيها، وصورتك وسيرتك والستوري.</p>
      <p>والبلد والجنس والعمر والعلاقة إن ذكرتها. قائمة أصدقائك يمكنك إخفاؤها.</p>
    </Part>
    <Part title="حقوق الرسوم">
      <p>
        الهدايا المتحركة من <a href="https://googlefonts.github.io/noto-emoji-animation/" target="_blank" rel="noreferrer" className="text-teal underline underline-offset-4">Noto Emoji من Google</a>، برخصة{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="text-teal underline underline-offset-4">CC BY 4.0</a>، بعد تصغيرها.
      </p>
    </Part>
  </div>
);
