import type { Look } from '../../shared/types';

/** The colour and picture chosen for a room or the entry screen, behind everything in an isolated parent. */
export function Backdrop({ look }: { look: Look | null }) {
  if (!look?.color && !look?.imageId) return null;
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ backgroundColor: look.color ?? undefined }}>
      {look.imageId && (
        <>
          <img src={`/api/backdrop/${look.imageId}`} alt="" className="size-full object-cover" />
          {/* Keeps text readable on any picture. */}
          <div className="absolute inset-0 bg-night/65" />
        </>
      )}
    </div>
  );
}
