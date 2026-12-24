import { Check, X } from 'lucide-react';
import type { Person, Thread } from '../../shared/types';
import { post } from '../lib/api';
import type { ChatEngine } from '../lib/engine';
import { ErrorLine, useAction } from '../ui/Dialog';
import { PersonRow } from './PersonRow';

/** Who wants to talk in private, answered in place. Pressing the name shows what they wrote first. */
export function TalkRequests({ engine, threads, onPeer }: { engine: ChatEngine; threads: Thread[]; onPeer: (person: Person) => void }) {
  const { busy, error, run } = useAction();
  const answer = (person: Person, accept: boolean) =>
    run(async () => {
      await post('threads/answer', { person: person.id, accept });
      engine.poke();
      if (accept) onPeer(person);
    });
  return (
    <>
      <ErrorLine>{error}</ErrorLine>
      <ul className="space-y-1.5">
        {threads.map(({ person, preview }) => (
          <PersonRow
            key={person.id}
            person={person}
            detail={preview}
            onOpen={onPeer}
            below={
              <div className="flex items-center gap-2 px-1 pb-2">
                <p className="min-w-0 flex-1 text-sm text-soft">يريد التحدث معك</p>
                <button type="button" disabled={busy} onClick={() => answer(person, true)} aria-label={`قبول التحدث مع ${person.name}`} className="btn btn-main !min-h-8 !px-3 !py-1 text-sm">
                  <Check className="size-4" />
                  قبول
                </button>
                <button type="button" disabled={busy} onClick={() => answer(person, false)} aria-label={`رفض التحدث مع ${person.name}`} className="btn btn-quiet !min-h-8 !px-3 !py-1 text-sm">
                  <X className="size-4" />
                  رفض
                </button>
              </div>
            }
          />
        ))}
      </ul>
    </>
  );
}
