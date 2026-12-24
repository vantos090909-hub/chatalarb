import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { GUEST_HOURS, STORY_HOURS } from '../../shared/rules.js';
import { removeFiles, REPORTED } from './media.js';

const BATCH = 200;

/**
 * Deletes guests who have not been here for GUEST_HOURS, with their messages, conversations and files.
 * Members are never touched. A guest in an open abuse report stays until the report is closed.
 */
export async function removeOldGuests(deadline: number): Promise<number> {
  let total = 0;
  for (;;) {
    const [{ guests, files }] = await query<{ guests: number; files: { id: string; chunks: number }[] }>(sql`
      with old as (
        select id from people p
        where role = 'guest' and guest_token_hash is not null
          and last_seen_at < now() - make_interval(hours => ${GUEST_HOURS}::int)
          and not exists (select 1 from room_rentals rr where rr.tenant_id = p.id and rr.ends_at > now())
          and not exists (select 1 from reports r where r.resolved_at is null and p.id in (r.reporter_id, r.target_id))
        order by last_seen_at limit ${BATCH} for update
      ), files as (
        select id, chunks from media
        where owner_id in (select id from old) or recipient_id in (select id from old)
      ), gone as (
        delete from people where id in (select id from old) returning id
      )
      select (select count(*)::int from gone) as guests, (select coalesce(json_agg(files), '[]') from files) as files`);
    await removeFiles(files);
    total += guests;
    if (guests < BATCH || Date.now() > deadline) return total;
  }
}

/** Deletes the messages, files and settings of rooms the owner closed. Files in an open report stay until it is closed. */
export async function clearClosedRooms(deadline: number): Promise<void> {
  const closed = sql`(select id from rooms where deleted_at is not null)`;
  await query(sql`
    with messages_gone as (delete from messages where room_id in ${closed}),
      looks as (delete from room_looks where room_id in ${closed}),
      sanctions as (delete from room_sanctions where room_id in ${closed}),
      keys as (delete from room_keys where room_id in ${closed}),
      seats as (delete from voice_seats where room_id in ${closed} or seen_at < now() - interval '1 hour'),
      signals as (delete from voice_signals where created_at < now() - interval '5 minutes')
    delete from room_pins where room_id in ${closed}`);
  for (;;) {
    const files = await query<{ id: string; chunks: number }>(sql`
      delete from media where id in (
        select id from media where room_id in ${closed} and not ${REPORTED} limit ${BATCH}
      ) returning id, chunks`);
    await removeFiles(files);
    if (files.length < BATCH || Date.now() > deadline) return;
  }
}

/** Deletes the comments of stories that ended. */
export async function clearOldComments(): Promise<void> {
  await query(sql`
    delete from story_comments c where not exists (
      select 1 from people p where p.id = c.owner_id and p.story_id = c.story_id
        and p.story_at > now() - make_interval(hours => ${STORY_HOURS}::int))`);
}

/** Deletes private files no message holds any more: opened view-once files whose removal failed, and uploads nobody sent. */
export async function clearLooseFiles(): Promise<void> {
  await removeFiles(
    await query<{ id: string; chunks: number }>(sql`
      delete from media where id in (
        select id from media where purpose = 'dm' and created_at < now() - interval '1 day' and not ${REPORTED}
          and not exists (select 1 from messages where media_id = media.id) limit ${BATCH}
      ) returning id, chunks`)
  );
}
