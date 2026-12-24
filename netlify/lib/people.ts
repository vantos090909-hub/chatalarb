import { sql, type SQL } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { foldArabic } from '../../shared/rooms.js';
import {
  BIO_MAX,
  canDecorateProfile,
  canHaveSong,
  canChangeRole,
  canRename,
  canRenameOthers,
  canSeeAccess,
  COLORS,
  DIAMOND_LEVEL,
  GUEST_HOURS,
  isOwner,
  NEW_MEMBER_DAYS,
  PROFILE_LEVEL,
  RENAME_COST,
  RENAME_LEVEL,
  SONG_TITLE_MAX,
  STORY_HOURS,
  STORY_MAX,
} from '../../shared/rules.js';
import type { FoundPerson, FriendsResponse, FriendState, MemberStats, Person, PersonProfile, Relation, Role } from '../../shared/types.js';
import { can } from '../../shared/permissions.js';
import { note } from './audit.js';
import { readAccess } from './bans.js';
import { toMe } from './chat.js';
import { removeOldGuests } from './cleanup.js';
import { findPerson, rentalsOf } from './economy.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import { ageOf, birthYear, cleanCountry, cleanGender, cleanName, cleanRelation, isOwnerName, type PersonRow } from './identity.js';
import { finishedUpload, removeMedia } from './media.js';
import { demand, demandFeature, denied } from './policy.js';
import { PRESENT, PERSON } from './private.js';
import { allowed, isBanned } from './terms.js';

/** Runs a query that selects only PERSON. */
export const queryPeople = async (statement: SQL): Promise<Person[]> =>
  (await query<{ person: Person }>(statement)).map((row) => row.person);

export const isNameTaken = (error: unknown): boolean => {
  for (let e = error as { code?: string; cause?: unknown } | undefined; e; e = e.cause as typeof e) {
    if (e.code === '23505') return true;
  }
  return false;
};

/** Changes the name and takes the points in one statement, so neither can happen alone. */
export async function rename(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const name = cleanName(body.name);
  const key = foldArabic(name);
  if (!key) throw new Refusal(400, 'bad_name');
  if (name === me.name) return json({ me: toMe(me) });
  if (!canRename(me)) throw can(me, 'rename') ? new Refusal(422, 'level_required') : denied(me, 'rename_off');
  if (me.role !== 'owner' && (await isBanned(name))) throw new Refusal(422, 'name_banned');
  if (me.role !== 'owner' && isOwnerName(key)) throw new Refusal(409, 'name_taken');

  let rows: { points: number }[];
  try {
    rows = await query(sql`
      with renamed as (
        update people set name = ${name}, name_key = ${key},
          points = case when role = 'owner' then points else points - ${RENAME_COST}::int end
        where id = ${me.id}::uuid and (role = 'owner' or points >= ${RENAME_LEVEL}::int)
        returning id, role, points
      ), noted as (
        insert into operations (kind, actor_id, target_id, delta, balance, note)
        select 'rename', id, id, ${-RENAME_COST}::int, points, ${`${me.name} ← ${name}`} from renamed where role <> 'owner'
      )
      select points from renamed`);
  } catch (error) {
    if (isNameTaken(error)) throw new Refusal(409, 'name_taken');
    throw error;
  }
  if (rows.length === 0) throw new Refusal(422, 'level_required');
  return json({ me: toMe({ ...me, name, points: rows[0].points }) });
}

/** Changes someone else's name, a guest's included, at any level and without taking points. The person is told. */
export async function renameOther(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const target = await findPerson(id);
  if (!canRenameOthers(me, target)) throw new Refusal(422, target.role === 'owner' ? 'owner_untouchable' : 'staff_only');
  const name = cleanName(body.name);
  const key = foldArabic(name);
  if (!key) throw new Refusal(400, 'bad_name');
  if (isOwnerName(key)) throw new Refusal(409, 'name_taken');
  try {
    const renamed = await query(sql`
      with renamed as (
        update people p set name = ${name}, name_key = ${key} where p.id = ${id}::uuid and p.role <> 'owner'
          and (p.role <> 'guest' or not exists (select 1 from people o where o.name_key = ${key} and o.role <> 'guest'))
        returning p.id
      ), noted as (
        insert into operations (kind, actor_id, target_id, note)
        select 'renamed', ${me.id}::uuid, id, ${`${target.name} ← ${name}`} from renamed where ${name !== target.name}::boolean
      )
      select id from renamed`);
    if (renamed.length === 0) throw new Refusal(409, 'name_taken');
  } catch (error) {
    if (isNameTaken(error)) throw new Refusal(409, 'name_taken');
    throw error;
  }
  return json({ name });
}

export async function saveSettings(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const pick = (key: string, current: boolean) => (typeof body[key] === 'boolean' ? (body[key] as boolean) : current);
  const color = (key: string, current: string | null) => {
    if (body[key] === undefined) return current;
    if (body[key] === null) return null;
    if (!can(me, 'colors')) throw new Refusal(422, me.role === 'guest' ? 'guest_style' : 'feature_off');
    if (!COLORS.some(({ value }) => value === body[key])) throw new Refusal(400, 'bad_request');
    return body[key] as string;
  };
  const next = {
    ...me,
    sound_on: pick('soundOn', me.sound_on),
    name_color: color('nameColor', me.name_color),
    text_color: color('textColor', me.text_color),
    country: body.country === undefined ? me.country : cleanCountry(body.country),
    gender: body.gender === undefined ? me.gender : cleanGender(body.gender),
    birth_year: body.age === undefined ? me.birth_year : birthYear(body.age),
    relation: body.relation === undefined ? me.relation : cleanRelation(body.relation),
    dm_closed: pick('dmClosed', me.dm_closed),
    block_media: pick('blockMedia', me.block_media),
    hide_friends: pick('hideFriends', me.hide_friends),
  };
  await query(sql`
    update people set dm_closed = ${next.dm_closed}, block_media = ${next.block_media}, hide_friends = ${next.hide_friends},
      sound_on = ${next.sound_on}, name_color = ${next.name_color}, text_color = ${next.text_color}, country = ${next.country},
      gender = ${next.gender}, birth_year = ${next.birth_year}::int, relation = ${next.relation}
    where id = ${me.id}::uuid`);
  return json({ me: toMe(next) });
}

/**
 * Picture, bio, song and story. Adding needs the level or the rank; removing is always allowed,
 * so someone who drops below the level can still take their own things down.
 */
export async function saveProfile(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const mayAdd = canDecorateProfile(me);

  if (body.bio !== undefined) {
    const bio = await allowed(cleanText(body.bio, BIO_MAX));
    if (bio && !mayAdd) throw new Refusal(422, 'level_required');
    await query(sql`update people set bio = ${bio} where id = ${me.id}::uuid`);
  }

  if (body.avatar !== undefined) {
    if (body.avatar !== null && !mayAdd) throw new Refusal(422, 'level_required');
    const mediaId = body.avatar === null ? null : (await finishedUpload(me, uuid(body.avatar), 'avatar')).id;
    await query(sql`update people set avatar_media_id = ${mediaId}::uuid where id = ${me.id}::uuid`);
    if (me.avatar_media_id !== mediaId) await removeMedia([me.avatar_media_id]);
  }

  if (body.song !== undefined) {
    const song = body.song as { mediaId?: unknown; title?: unknown } | null;
    if (song) demandFeature(me, 'songs');
    if (song && !canHaveSong(me)) throw new Refusal(422, 'song_role');
    const mediaId = song ? (await finishedUpload(me, uuid(song.mediaId), 'song')).id : null;
    const title = song ? await allowed(cleanText(song.title, SONG_TITLE_MAX)) : '';
    await query(sql`
      update people set song_media_id = ${mediaId}::uuid, song_title = ${title} where id = ${me.id}::uuid`);
    if (me.song_media_id !== mediaId) await removeMedia([me.song_media_id]);
  }

  if (body.story !== undefined) {
    const story = body.story as { mediaId?: unknown; text?: unknown } | null;
    if (story) demandFeature(me, 'stories');
    if (story && !mayAdd) throw new Refusal(422, 'level_required');
    const text = story ? await allowed(cleanText(story.text ?? '', STORY_MAX)) : '';
    const mediaId = story?.mediaId ? (await finishedUpload(me, uuid(story.mediaId), 'story')).id : null;
    if (story && !text && !mediaId) throw new Refusal(400, 'bad_request');
    await query(sql`
      with comments as (delete from story_comments where owner_id = ${me.id}::uuid)
      update people set story_text = ${text}, story_media_id = ${mediaId}::uuid, story_id = gen_random_uuid(),
        story_at = case when ${story !== null}::boolean then now() end
      where id = ${me.id}::uuid`);
    if (me.story_media_id !== mediaId) await removeMedia([me.story_media_id]);
  }
  return readProfile(me, me.id);
}

const friendsOf = (id: string) => queryPeople(sql`
  select ${PERSON} from friendships f
  join people p on p.id = case when f.requester_id = ${id}::uuid then f.addressee_id else f.requester_id end
  where f.accepted and ${id}::uuid in (f.requester_id, f.addressee_id)
  order by ${PRESENT} desc, p.name limit 200`);

export async function readProfile(me: PersonRow, id: string): Promise<Response> {
  type Row = {
    person: Person;
    role_expires_at: string | Date | null;
    title_expires_at: string | Date | null;
    hide_friends: boolean;
    bio: string;
    song_media_id: string | null;
    song_title: string;
    story_text: string;
    story_media_id: string | null;
    story_at: string | Date | null;
    story_live: boolean | null;
    ignored: boolean;
    account_no: number;
    birth_year: number | null;
    relation: Relation | null;
    created_at: string | Date;
    last_seen_at: string | Date;
    here: string | null;
  };
  const [[row], [link], [rank]] = await Promise.all([
    query<Row>(sql`
      select ${PERSON}, p.role_expires_at, p.title_expires_at, p.hide_friends, p.bio, p.song_media_id, p.song_title, p.story_text, p.story_media_id, p.story_at,
        p.account_no, p.birth_year, p.relation, p.created_at, p.last_seen_at,
        case when ${PRESENT} then p.room_id end as here,
        p.story_at > now() - make_interval(hours => ${STORY_HOURS}::int) as story_live,
        exists (select 1 from ignores where owner_id = ${me.id}::uuid and target_id = p.id) as ignored
      from people p where p.id = ${id}::uuid`),
    query<{ requester_id: string; accepted: boolean }>(sql`
      select requester_id, accepted from friendships
      where (requester_id = ${me.id}::uuid and addressee_id = ${id}::uuid)
         or (requester_id = ${id}::uuid and addressee_id = ${me.id}::uuid)`),
    query<{ by: string | null; role: Role; at: string | Date }>(sql`
      select a.name as by, o.role, o.created_at as at from operations o left join people a on a.id = o.actor_id
      where o.kind = 'rank' and o.target_id = ${id}::uuid order by o.created_at desc limit 1`),
  ]);
  if (!row) throw new Refusal(404, 'not_found');

  let friendState: FriendState = 'none';
  if (link) friendState = link.accepted ? 'friends' : link.requester_id === me.id ? 'sent' : 'received';
  const { person } = row;
  const { features } = me.policy;
  const hidden = person.id !== me.id && (row.hide_friends || !can(me, 'seeFriends') || !features.friends);
  const inside = me.id === person.id || canChangeRole(me, person) || can(me, 'rooms');
  const endOf = (end: string | Date | null) =>
    inside && end && new Date(end).getTime() > Date.now() ? new Date(end).toISOString() : null;
  const profile: PersonProfile = {
    ...person,
    no: row.account_no,
    age: ageOf(row.birth_year),
    relation: row.relation,
    joinedAt: new Date(row.created_at).toISOString(),
    lastSeenAt: new Date(row.last_seen_at).toISOString(),
    roomId: row.here,
    bio: row.bio,
    song: features.songs && row.song_media_id && canHaveSong(person) ? { mediaId: row.song_media_id, title: row.song_title } : null,
    story:
      features.stories && row.story_live && row.story_at
        ? { text: row.story_text, mediaId: row.story_media_id, postedAt: new Date(row.story_at).toISOString() }
        : null,
    friends: hidden ? null : await friendsOf(person.id),
    friendState,
    ignored: row.ignored,
    roleEndsAt: endOf(row.role_expires_at),
    titleEndsAt: person.title && endOf(row.title_expires_at),
    rankedBy: rank && canChangeRole(me, person) ? { name: rank.by ?? '', role: rank.role, at: new Date(rank.at).toISOString() } : null,
    rentals: inside ? await rentalsOf({ tenant: person.id }) : [],
    access: canSeeAccess(me, person) ? await readAccess(person.id) : null,
  };
  return json(profile);
}

export async function readFriends(me: PersonRow): Promise<Response> {
  const [friends, received, sent] = await Promise.all([
    friendsOf(me.id),
    queryPeople(sql`select ${PERSON} from friendships f join people p on p.id = f.requester_id
      where f.addressee_id = ${me.id}::uuid and not f.accepted order by f.created_at desc limit 100`),
    queryPeople(sql`select ${PERSON} from friendships f join people p on p.id = f.addressee_id
      where f.requester_id = ${me.id}::uuid and not f.accepted order by f.created_at desc limit 100`),
  ]);
  return json({ friends, received, sent } satisfies FriendsResponse);
}

export async function changeFriend(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const id = uuid(body.person);
  if (me.role === 'guest') throw new Refusal(422, 'account_required');
  demandFeature(me, 'friends');
  if (id === me.id) throw new Refusal(400, 'bad_request');

  if (body.action === 'remove') {
    await query(sql`
      delete from friendships
      where (requester_id = ${me.id}::uuid and addressee_id = ${id}::uuid)
         or (requester_id = ${id}::uuid and addressee_id = ${me.id}::uuid)`);
    return json({ friendState: 'none' satisfies FriendState });
  }
  if (body.action !== 'add') throw new Refusal(400, 'bad_request');

  // Asking someone who already asked me accepts their request.
  const accepted = await query(sql`
    with friends as (
      update friendships set accepted = true
      where requester_id = ${id}::uuid and addressee_id = ${me.id}::uuid and not accepted returning requester_id
    ), told as (
      insert into notices (person_id, kind, actor_id) select requester_id, 'friend', ${me.id}::uuid from friends
    ), talking as (
      update threads set state = 'open' from friends
      where (owner_id = ${me.id}::uuid and peer_id = ${id}::uuid) or (owner_id = ${id}::uuid and peer_id = ${me.id}::uuid)
    )
    select 1 as ok from friends`);
  if (accepted.length > 0) return json({ friendState: 'friends' satisfies FriendState });

  const [target] = await query<{ role: Role; blocked: boolean }>(sql`
    select role, exists (
      select 1 from ignores where (owner_id = p.id and target_id = ${me.id}::uuid)
        or (owner_id = ${me.id}::uuid and target_id = p.id)) as blocked
    from people p where id = ${id}::uuid`);
  if (!target || target.role === 'guest' || target.blocked) throw new Refusal(422, 'cannot_befriend');
  await query(sql`
    insert into friendships (requester_id, addressee_id) values (${me.id}::uuid, ${id}::uuid) on conflict do nothing`);
  return json({ friendState: 'sent' satisfies FriendState });
}

export async function readIgnored(me: PersonRow): Promise<Response> {
  return json({
    people: await queryPeople(sql`
      select ${PERSON} from ignores i join people p on p.id = i.target_id
      where i.owner_id = ${me.id}::uuid order by i.created_at desc limit 200`),
  });
}

export async function changeIgnore(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const id = uuid(body.person);
  if (id === me.id) throw new Refusal(400, 'bad_request');
  if (body.on === true) {
    await query(sql`
      with unfriended as (
        delete from friendships
        where (requester_id = ${me.id}::uuid and addressee_id = ${id}::uuid)
           or (requester_id = ${id}::uuid and addressee_id = ${me.id}::uuid)
      )
      insert into ignores (owner_id, target_id)
      select ${me.id}::uuid, id from people where id = ${id}::uuid on conflict do nothing`);
  } else {
    await query(sql`delete from ignores where owner_id = ${me.id}::uuid and target_id = ${id}::uuid`);
  }
  return json({ ignored: body.on === true });
}

export const nameLike = (search: string) => `%${foldArabic(search).slice(0, 30).replace(/[\\%_]/g, '\\$&')}%`;

/** An account number typed into a search box, in either kind of digits. */
const number = (params: URLSearchParams) =>
  (params.get('q') ?? '').replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/^\s*#?/, '').trim();

/** Opens a profile from its link. */
export async function readAccount(params: URLSearchParams): Promise<Response> {
  const [row] = await query<{ id: string }>(sql`select id from people where account_no::text = ${params.get('no')}`);
  if (!row) throw new Refusal(404, 'not_found');
  return json({ person: await findPerson(row.id) });
}

/** Finds people by name or number, gender, country, how long they have been members, and the room they are in now. */
export async function findPeople(me: PersonRow, params: URLSearchParams): Promise<Response> {
  const room = params.get('room');
  const gender = params.get('gender');
  const country = params.get('country');
  const age = params.get('age');
  const rows = await query<{ person: Person; room_id: string | null }>(sql`
    select * from (
      select ${PERSON}, p.id, p.role, p.name, p.name_key, p.account_no, p.points, p.gender, p.country,
        p.created_at > now() - make_interval(days => ${NEW_MEMBER_DAYS}::int) as fresh,
        ${PRESENT} as here,
        case when ${PRESENT} then p.room_id end as room_id
      from people p
    ) found
    where id <> ${me.id}::uuid and (role <> 'guest' or here) and (name_key like ${nameLike(params.get('q') ?? '')} or account_no::text = ${number(params)})
      and (${room}::text is null or room_id = ${room})
      and case ${gender}::text when 'male' then gender = 'male' when 'female' then gender = 'female'
        when 'neutral' then gender is null else true end
      and (${country}::text is null or country = ${country})
      and case ${age}::text when 'new' then role <> 'guest' and fresh when 'old' then role <> 'guest' and not fresh else true end
    order by here desc, points desc, name limit 40`);
  return json({ people: rows.map((row): FoundPerson => ({ person: row.person, roomId: row.room_id })) });
}

const MEMBER_FILTERS: Record<string, SQL> = {
  all: sql`true`,
  members: sql`p.role <> 'guest'`,
  guests: sql`p.role = 'guest'`,
  ranks: sql`p.role in ('vip', 'moderator', 'admin', 'advisor', 'coowner') and coalesce(p.role_expires_at > now(), true)`,
  titles: sql`p.title is not null and coalesce(p.title_expires_at > now(), true)`,
  level10: sql`p.role not in ('guest', 'owner') and p.points >= ${PROFILE_LEVEL}::int`,
  level20: sql`p.role not in ('guest', 'owner') and p.points >= ${DIAMOND_LEVEL}::int`,
};

/** Everyone the owner manages, guests included: whoever is here first, then by points. */
export async function searchMembers(me: PersonRow, params: URLSearchParams): Promise<Response> {
  demand(me, 'members');
  const kind = params.get('kind') ?? 'all';
  if (!Object.hasOwn(MEMBER_FILTERS, kind)) throw new Refusal(400, 'bad_request');
  return json({
    people: await queryPeople(sql`
      select ${PERSON} from people p where ${MEMBER_FILTERS[kind]} and (p.name_key like ${nameLike(params.get('q') ?? '')} or p.account_no::text = ${number(params)})
      order by ${PRESENT} desc, p.points desc, p.name limit 80`),
  });
}

export async function readMemberStats(me: PersonRow): Promise<Response> {
  demand(me, 'members');
  const [stats] = await query<MemberStats>(sql`
    select count(*)::int as all, count(*) filter (where ${MEMBER_FILTERS.ranks})::int as ranks,
      count(*) filter (where ${MEMBER_FILTERS.titles})::int as titles,
      count(*) filter (where ${MEMBER_FILTERS.members})::int as members,
      count(*) filter (where ${MEMBER_FILTERS.guests})::int as guests,
      count(*) filter (where ${MEMBER_FILTERS.level10})::int as level10,
      count(*) filter (where ${MEMBER_FILTERS.level20})::int as level20,
      count(*) filter (where p.role = 'guest' and p.last_seen_at < now() - make_interval(hours => ${GUEST_HOURS}::int))::int as "oldGuests"
    from people p`);
  return json(stats);
}

/** Runs the hourly guest cleanup now, by the same three-day rule. */
export async function cleanGuests(me: PersonRow): Promise<Response> {
  if (!isOwner(me.role)) throw new Refusal(422, 'owner_only');
  const removed = await removeOldGuests(Date.now() + 15_000);
  await note(me, 'guestsCleaned', { note: String(removed) });
  return json({ removed });
}

/** Ready-made lists: everyone online, the distinguished (staff, VIP and titles), and the highest balances. */
export async function readDirectory(list: string | null): Promise<Response> {
  type Row = { person: Person; room_id: string | null };
  const row = sql`${PERSON}, case when ${PRESENT} then p.room_id end as room_id`;
  const title = sql`case when p.title_expires_at <= now() then null else p.title end`;
  const role = sql`case when p.role_expires_at <= now() then 'member' else p.role end`;
  const lists: Record<string, SQL> = {
    online: sql`select ${row} from people p where ${PRESENT} order by p.points desc, p.name limit 200`,
    vip: sql`select ${row} from people p
      where ${title} is not null or ${role} in ('vip', 'moderator', 'admin', 'advisor', 'coowner', 'owner')
      order by array_position(array['owner', 'coowner', 'advisor', 'admin', 'moderator'], ${role}) nulls last, ${title} is null, p.points desc
      limit 100`,
    rich: sql`select ${row} from people p where p.role <> 'guest' and p.points > 0 order by p.points desc, p.created_at limit 50`,
  };
  const statement = Object.hasOwn(lists, list ?? '') ? lists[list!] : null;
  if (!statement) throw new Refusal(400, 'bad_request');
  return json({ people: (await query<Row>(statement)).map((r): FoundPerson => ({ person: r.person, roomId: r.room_id })) });
}
