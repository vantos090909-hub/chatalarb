import { useState } from 'react';
import { Download, EllipsisVertical, Share, SquarePlus } from 'lucide-react';
import { install, useInstalled } from '../lib/install';
import { Dialog } from './Dialog';

const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Hidden once the chat runs as an app. */
export function InstallButton({ className = '' }: { className?: string }) {
  const installed = useInstalled();
  const [help, setHelp] = useState(false);
  if (installed) return null;

  return (
    <>
      <button type="button" onClick={async () => setHelp(!(await install()))} className={`btn btn-quiet w-full ${className}`}>
        <Download className="size-5 text-gold" />
        تثبيت التطبيق على هاتفك
      </button>
      {help && <InstallHelp onClose={() => setHelp(false)} />}
    </>
  );
}

/** For browsers that do not open an install window themselves. */
export const InstallHelp = ({ onClose }: { onClose: () => void }) => (
  <Dialog title="تثبيت التطبيق" onClose={onClose}>
    <ol className="space-y-4 leading-relaxed">
      {isApple ? (
        <>
          <Step icon={Share}>افتح الموقع في متصفح Safari واضغط زر المشاركة.</Step>
          <Step icon={SquarePlus}>اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».</Step>
        </>
      ) : (
        <>
          <Step icon={EllipsisVertical}>افتح الموقع في متصفح Chrome على هاتفك واضغط قائمة النقاط الثلاث.</Step>
          <Step icon={Download}>اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</Step>
        </>
      )}
    </ol>
  </Dialog>
);

const Step = ({ icon: Icon, children }: { icon: typeof Share; children: string }) => (
  <li className="flex items-start gap-3">
    <Icon aria-hidden="true" className="mt-1 size-5 shrink-0 text-teal" />
    {children}
  </li>
);
