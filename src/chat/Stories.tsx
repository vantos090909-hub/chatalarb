import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquareText, SendHorizontal, Trash2 } from 'lucide-react';
import { COMMENT_MAX } from '../../shared/rules';
import type { Me, Person, StoriesResponse, StoryComment, WallStory } from '../../shared/types';
import { post } from '../lib/api';
import { momentText } from '../lib/dates';
import { useData } from '../lib/useData';
import { ConfirmDialog, ErrorLine, useAction } from '../ui/Dialog';
import { LevelStar } from '../ui/LevelStar';
import { PersonName, Words } from '../ui/PersonName';
import { PrivateImage } from './Attachment';
import { EmptyNote } from './PersonRow';

const REFRESH_MS = 15_000;
/** Comments shown before the rest is asked for. */
const SHORT = 4;

const CLOSED = {
  off: 'التعليق على الستوريات متوقف لك الآن.',
  muted: 'أنت مكتوم في كل الغرف الآن، فلا يمكنك التعليق.',
};

/** Whose story to bring into view. The key rises with every request, so asking twice works twice. */
export interface StoryFocus {
  key: number;
  personId: string;
}

interface Props {
  me: Me;
  /** Changes when a friend posts a story or someone comments on mine. */
  version: string;
  focus: StoryFocus | null;
  onProfile: (person: Person) => void;
  onEdit: () => void;
}

/** My story and my friends', each with its comments and a line to write one. The owner sees everyone's. */
export function Stories({ me, version, focus, onProfile, onEdit }: Props) {
  const { data, error, load } = useData<StoriesResponse>('stories', version, REFRESH_MS);
  const [deleting, setDeleting] = useState<StoryComment | null>(null);
  const [removing, setRemoving] = useState<WallStory | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const handled = useRef<number | null>(null);

  // Once per request, when its story is on the screen, ready for a comment; later refreshes leave the reader where they are.
  useEffect(() => {
    if (!data || !focus || handled.current === focus.key) return;
    handled.current = focus.key;
    const card = list.current?.querySelector(`[data-person="${focus.personId}"]`);
    card?.scrollIntoView({ block: 'start' });
    if (focus.personId !== me.id) card?.querySelector('input')?.focus({ preventScroll: true });
  }, [data, focus, me.id]);

  if (!data) return error ? <ErrorLine>{error}</ErrorLine> : <EmptyNote>جارٍ التحميل…</EmptyNote>;
  const missing = focus && !data.stories.some(({ person }) => person.id === focus.personId);
  return (
    <>
      {missing && <EmptyNote>انتهى هذا الستوري أو حُذف مع تعليقاته.</EmptyNote>}
      {!data.stories.some(({ person }) => person.id === me.id) && (
        <button type="button" onClick={onEdit} className="btn btn-quiet mb-2 w-full">انشر ستوري لأصدقائك</button>
      )}
      {data.stories.length === 0 && <EmptyNote>لا ستوريات الآن. حين ينشر صديق ستوري يظهر هنا 24 ساعة، ويمكنك التعليق عليه.</EmptyNote>}
      <ul ref={list} className="space-y-3">
        {data.stories.map((story) => (
          <StoryCard
            key={story.id}
            story={story}
            mine={story.person.id === me.id}
            focused={story.person.id === focus?.personId}
            closed={data.closed}
            onProfile={onProfile}
            onDelete={setDeleting}
            onRemove={setRemoving}
            onChanged={load}
          />
        ))}
      </ul>
      {deleting && (
        <ConfirmDialog
          title="حذف التعليق"
          text="يُحذف التعليق عند الجميع، ولا يمكن استعادته."
          action="حذف"
          onConfirm={async () => {
            await post(`comments/${deleting.id}/remove`, {});
            await load();
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="حذف الستوري"
          text="يُحذف الستوري مع تعليقاته عند الجميع، ولا يمكن استعادته."
          action="حذف"
          onConfirm={async () => {
            await post(`stories/${removing.id}/remove`, {});
            await load();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

interface CardProps {
  story: WallStory;
  mine: boolean;
  focused: boolean;
  closed: StoriesResponse['closed'];
  onProfile: (person: Person) => void;
  onDelete: (comment: StoryComment) => void;
  onRemove: (story: WallStory) => void;
  onChanged: () => Promise<void>;
}

function StoryCard({ story, mine, focused, closed, onProfile, onDelete, onRemove, onChanged }: CardProps) {
  const { id, person, text, mediaId, postedAt, removable, comments } = story;
  const [all, setAll] = useState(false);
  const shown = all || focused ? comments : comments.slice(-SHORT);
  return (
    <li data-person={person.id} className={`scroll-mt-1 rounded-xl border bg-panel p-2.5 ${focused ? 'border-gold' : 'border-line'}`}>
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => onProfile(person)} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-start">
          <LevelStar person={person} className="size-8" />
          <span className="min-w-0 flex-1">
            {mine ? <span className="font-bold text-gold">ستوريك</span> : <PersonName person={person} className="text-sm font-bold" />}
            <time dateTime={postedAt} className="block text-xs text-soft">{momentText(postedAt)}</time>
          </span>
        </button>
        {removable && (
          <button type="button" onClick={() => onRemove(story)} aria-label={mine ? 'حذف ستوريك' : `حذف ستوري ${person.name}`} className="icon-btn">
            <Trash2 className="size-5" />
          </button>
        )}
      </div>
      <div className="mt-2 space-y-2">
        {mediaId && <PrivateImage key={mediaId} mediaId={mediaId} alt={`ستوري ${person.name}`} />}
        {text && <p dir="auto" className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]"><Words>{text}</Words></p>}
      </div>

      <section aria-label={`تعليقات ستوري ${person.name}`} className="mt-2 border-t border-line pt-2">
        <h3 className="flex items-center gap-1.5 text-xs text-soft">
          <MessageSquareText aria-hidden="true" className="size-4 text-gold" />
          {comments.length > 0 ? `التعليقات (${comments.length})` : 'لا تعليقات بعد'}
        </h3>
        {shown.length < comments.length && (
          <button type="button" onClick={() => setAll(true)} className="min-h-9 text-sm text-teal underline underline-offset-4">
            عرض التعليقات السابقة ({comments.length - shown.length})
          </button>
        )}
        <ol className="mt-1 space-y-1">
          {shown.map((comment) => (
            <li key={comment.id} className="flex items-start gap-2">
              <button type="button" onClick={() => onProfile(comment.author)} aria-label={`ملف ${comment.author.name}`} className="mt-1 shrink-0 rounded-lg">
                <LevelStar person={comment.author} className="size-6" />
              </button>
              <div className="min-w-0 flex-1">
                <PersonName person={comment.author} className="text-xs font-bold" />
                <p dir="auto" className="text-sm leading-relaxed [overflow-wrap:anywhere]"><Words>{comment.text}</Words></p>
                <time dateTime={comment.createdAt} className="block text-tiny text-dim">{momentText(comment.createdAt)}</time>
              </div>
              {comment.removable && (
                <button type="button" onClick={() => onDelete(comment)} aria-label={`حذف تعليق ${comment.author.name}`} className="icon-btn !size-8">
                  <Trash2 className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ol>
        {closed ? <p className="mt-2 text-sm text-soft">{CLOSED[closed]}</p> : <CommentForm storyId={id} name={mine ? null : person.name} onSent={onChanged} />}
      </section>
    </li>
  );
}

function CommentForm({ storyId, name, onSent }: { storyId: string; name: string | null; onSent: () => Promise<void> }) {
  const [text, setText] = useState('');
  // Kept until the server answers, so trying again after a lost connection adds the comment once.
  const id = useRef(crypto.randomUUID());
  const { busy, error, run } = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim()) return;
    void run(async () => {
      await post(`stories/${storyId}/comments`, { id: id.current, text });
      id.current = crypto.randomUUID();
      setText('');
      await onSent();
    });
  }

  return (
    <form onSubmit={submit} className="mt-2">
      <div className="flex items-center gap-1.5">
        <input
          value={text}
          maxLength={COMMENT_MAX}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={name ? 'اكتب تعليقاً' : 'رد على التعليقات'}
          aria-label={name ? `تعليق على ستوري ${name}` : 'رد على ستوريك'}
          onChange={(event) => setText(event.target.value)}
          className="field min-w-0 flex-1 !py-1.5"
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="إرسال التعليق" className="btn btn-main !min-h-10 !px-3">
          <SendHorizontal className="size-5 -scale-x-100" />
        </button>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </form>
  );
}
