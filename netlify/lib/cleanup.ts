import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { GUEST_HOURS } from '../../shared/rules.js';
import { removeFiles } from './media.js';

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
