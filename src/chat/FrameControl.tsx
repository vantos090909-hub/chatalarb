import { canFrame, FRAMES } from '../../shared/rules';
import type { Frame, Me, Person } from '../../shared/types';
import { post } from '../lib/api';
import { ErrorLine, useAction } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';

/** An owner gives a frame with one press, and it stays until an owner takes it back. */
export function FrameControl({ me, person, onChanged }: { me: Me; person: Person; onChanged: () => Promise<void> }) {
  const { busy, error, run } = useAction();
  if (!canFrame(me, person)) return null;
  const choices: { frame: Frame | null; label: string }[] = [
    { frame: null, label: 'بلا إطار' },
    ...Object.entries(FRAMES).map(([frame, label]) => ({ frame: frame as Frame, label })),
  ];
  return (
    <div className="py-3">
      <p className="mb-2 text-sm text-soft">إطار الصورة، يبقى حتى تزيله</p>
      <div role="group" aria-label={`إطار ${person.name}`} className="grid grid-cols-3 gap-1.5">
        {choices.map(({ frame, label }) => (
          <button
            key={label}
            type="button"
            disabled={busy}
            aria-pressed={person.frame === frame}
            onClick={() =>
              run(async () => {
                await post(`people/${person.id}/frame`, { frame });
                await onChanged();
              })
            }
            className={`flex flex-col items-center gap-2 rounded-lg border px-1 pb-1.5 pt-3 text-sm ${person.frame === frame ? 'border-gold bg-gold-deep text-gold' : 'border-line text-soft hover:bg-raise'}`}
          >
            <LevelStar bare person={{ ...person, frame }} className="size-9" />
            {label}
          </button>
        ))}
      </div>
      <ErrorLine>{error}</ErrorLine>
    </div>
  );
}
