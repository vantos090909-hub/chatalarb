import { GUEST_MEDIA } from '../lib/api';
import { Dialog } from '../ui/Dialog';

/** Shown when a guest presses the picture or video button in a private conversation. */
export function GuestMediaDialog({ onSignUp, onClose }: { onSignUp: () => void; onClose: () => void }) {
  return (
    <Dialog title="الصور والفيديو للأعضاء" onClose={onClose}>
      <p className="leading-relaxed">{GUEST_MEDIA}</p>
      <div className="mt-5 flex gap-3">
        <button type="button" onClick={onSignUp} className="btn btn-main flex-1">
          تسجيل حساب
        </button>
        <button type="button" onClick={onClose} className="btn btn-quiet flex-1">
          ليس الآن
        </button>
      </div>
    </Dialog>
  );
}
