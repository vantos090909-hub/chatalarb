import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { can } from '../../shared/permissions.js';
import { COMMENT_MAX, STORY_HOURS } from '../../shared/rules.js';
import type { Person, StoriesResponse, StoryComment, WallStory } from '../../shared/types.js';
import { note } from './audit.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { removeMedia } from './media.js';
import { demandFeature, denied } from './policy.js';
import { PERSON } from './private.js';
import { screen } from './superbot.js';
import { isBanned } from './terms.js';

const STORIES = 60;
/** The latest comments shown under one story. */
const COMMENTS = 100;
const COMMENTS_PER_MINUTE = 6;
const iso = (value: string | Date) => new Date(value).toISOString();

const LIVE = sql`p.story_at > now() - make_interval(hours => ${STORY_HOURS}::int)`;

/** Whose stories someone sees: their own and their friends'. The first owner watches over all of them. */
const visibleTo = (me: PersonRow) => sql`(${me.role === 'owner'}::boolean or p.id = ${me.id}::uuid or exists (
  select 1 from friendships f where f.accepted
    and ((f.requester_id = ${me.id}::uuid and f.addressee_id = p.id) or (f.addressee_id = ${me.id}::uuid and f.requester_id = p.id))
))`;

/** Someone silenced in every room, or kept out of all of them, does not write under stories either. */
async function whyClosed(me: PersonRow): Promise<StoriesResponse['closed']> {
  if (me.role === 'owner') return null;
  if (!can(me, 'comment')) return 'off';
  const held = await query(sql`
    select 1 as ok from room_sanctions where room_id = '*' and person_id = ${me.id}::uuid and until > now() limit 1`);
  return held.length > 0 ? 'muted' : null;
}

function demandWall(me: PersonRow): void {
  if (me.role === 'guest') throw new Refusal(422, 'account_required');
  demandFeature(me, 'friends');
  demandFeature(me, 'stories');
}

export async function readStories(me: PersonRow): Promise<Response> {
  demandWall(me);
  type StoryRow = { id: string; person: Person; text: string; media_id: string | null; posted_at: string | Date };
  const [rows, closed] = await Promise.all([
    query<StoryRow>(sql`
      select p.story_id as id, ${PERSON}, p.story_text as text, p.story_media_id as media_id, p.story_at as posted_at
      from people p
      where ${LIVE} and ${visibleTo(me)}
        and not exists (select 1 from ignores where owner_id = ${me.id}::uuid and target_id = p.id)
      order by p.id = ${me.id}::uuid desc, p.story_at desc limit ${STORIES}`),
    whyClosed(me),
  ]);

  type CommentRow = { id: string; story_id: string; owner_id: string; body: string; created_at: string | Date; person: Person };
  const comments = rows.length === 0 ? [] : await query<CommentRow>(sql`
    select c.id, c.story_id, c.owner_id, c.body, c.created_at, ${PERSON} from (
      select *, row_number() over (partition by story_id order by created_at desc) as place from story_comments
      where story_id in (select value::uuid from jsonb_array_elements_text(${JSON.stringify(rows.map((row) => row.id))}::jsonb))
        and not exists (select 1 from ignores where owner_id = ${me.id}::uuid and target_id = author_id)
    ) c join people p on p.id = c.author_id
    where c.place <= ${COMMENTS} order by c.created_at, c.id`);

  const under = new Map<string, StoryComment[]>();
  for (const row of comments) {
    const list = under.get(row.story_id) ?? [];
    list.push({
      id: row.id,
      author: row.person,
      text: row.body,
      createdAt: iso(row.created_at),
      removable: me.role === 'owner' || row.owner_id === me.id || row.person.id === me.id,
    });
    under.set(row.story_id, list);
  }
  const stories: WallStory[] = rows.map((row) => ({
    id: row.id,
    person: row.person,
    text: row.text,
    mediaId: row.media_id,
    postedAt: iso(row.posted_at),
    removable: me.role === 'owner' || row.person.id === me.id,
    comments: under.get(row.id) ?? [],
  }));
  return json({ stories, closed } satisfies StoriesResponse);
}

/**
 * Writes under a story and tells its owner in the same step. The browser chooses the id, so a repeated request adds
 * nothing. The usual rules apply to everyone but the first owner.
 */
export async function addComment(me: PersonRow, storyId: string, body: Record<string, unknown>): Promise<Response> {
  demandWall(me);
  const id = uuid(body.id);
  const text = cleanText(body.text, COMMENT_MAX);
  if (!text) throw new Refusal(400, 'bad_request');
  if (me.role !== 'owner') {
    const closed = await whyClosed(me);
    if (closed === 'off') throw denied(me, 'feature_off');
    if (closed === 'muted') throw new Refusal(422, 'muted');
    const [[recent], banned] = await Promise.all([
      query<{ count: number }>(sql`
        select count(*)::int as count from story_comments
        where author_id = ${me.id}::uuid and created_at > now() - interval '1 minute'`),
      isBanned(text),
    ]);
    if (recent.count >= COMMENTS_PER_MINUTE) throw new Refusal(429, 'slow_down');
    if (banned) throw new Refusal(422, 'banned_text');
    await screen(me, text, null, 'في تعليق ستوري');
  }
  const added = await query<{ found: boolean }>(sql`
    with story as (
      select p.id, p.story_id from people p
      where p.story_id = ${storyId}::uuid and ${LIVE} and ${visibleTo(me)}
        and (${me.role === 'owner'}::boolean or not exists (
          select 1 from ignores where (owner_id = p.id and target_id = ${me.id}::uuid) or (owner_id = ${me.id}::uuid and target_id = p.id)))
    ), added as (
      insert into story_comments (id, story_id, owner_id, author_id, body)
      select ${id}::uuid, story_id, id, ${me.id}::uuid, ${text} from story
      on conflict (id) do nothing returning id, owner_id
    ), told as (
      insert into notices (person_id, kind, actor_id, comment_id, body)
      select owner_id, 'comment', ${me.id}::uuid, id, ${text.slice(0, 160)} from added where owner_id <> ${me.id}::uuid
    )
    select true as found from story`);
  if (added.length === 0) throw new Refusal(422, 'story_gone');
  return json({ added: true }, 201);
}

/** The story's owner takes back any comment under it, a writer their own, and the first owner any at all. */
export async function removeComment(me: PersonRow, id: string): Promise<Response> {
  const [gone] = await query<{ owner_id: string; author_id: string; author: string }>(sql`
    delete from story_comments c using people p
    where c.id = ${id}::uuid and p.id = c.author_id
      and (${me.role === 'owner'}::boolean or ${me.id}::uuid in (c.owner_id, c.author_id))
    returning c.owner_id, c.author_id, p.name as author`);
  if (!gone) throw new Refusal(404, 'not_found');
  // Only what was done with authority goes into the record.
  if (gone.author_id !== me.id && gone.owner_id !== me.id) await note(me, 'erased', { note: `${gone.author} · تعليق على ستوري` });
  return json({ removed: true });
}

/** Takes a whole story down with its comments and its picture: its poster their own, and the first owner anyone's. */
export async function removeStory(me: PersonRow, storyId: string): Promise<Response> {
  const [gone] = await query<{ id: string; name: string; media_id: string | null }>(sql`
    with story as (
      select id, name, story_media_id from people
      where story_id = ${storyId}::uuid and story_at is not null
        and (${me.role === 'owner'}::boolean or id = ${me.id}::uuid)
      for update
    ), comments as (
      delete from story_comments where owner_id in (select id from story)
    ), cleared as (
      update people set story_text = '', story_media_id = null, story_id = gen_random_uuid(), story_at = null
      where id in (select id from story)
    )
    select id, name, story_media_id as media_id from story`);
  if (!gone) throw new Refusal(404, 'not_found');
  await removeMedia([gone.media_id]);
  if (gone.id !== me.id) await note(me, 'erased', { note: `${gone.name} · ستوري` });
  return json({ removed: true });
}
