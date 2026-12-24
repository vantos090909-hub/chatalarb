import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import type { DmBlock, MediaBlock, Person } from '../../shared/types.js';
import { Refusal } from './http.js';
import type { PersonRow } from './identity.js';
import { isStaff } from '../../shared/rules.js';

/** Someone counts as online for this long after their last request. */
export const ONLINE = sql.raw(`interval '45 seconds'`);

/** Everything about a person that others see, as one JSON column. Expects `people p` in the query. */
export const PERSON = sql`json_build_object(
  'id', p.id, 'name', p.name, 'role', case when p.role_expires_at <= now() then 'member' else p.role end, 'title', case when p.title_expires_at <= now() then null else p.title end, 'awards', p.awards, 'points', p.points, 'online', p.last_seen_at > now() - ${ONLINE},
  'country', p.country, 'gender', p.gender,
  'adminOf', (select coalesce(json_agg(rr.room_id), '[]') from room_rentals rr where rr.tenant_id = p.id and rr.ends_at > now()),
  'avatarId', p.avatar_media_id, 'nameColor', p.name_color, 'textColor', p.text_color
) as person`;

interface PeerRow {
  person: Person;
  dm_closed: boolean;
  block_media: boolean;
  i_ignore: boolean;
  ignores_me: boolean;
  my_state: string | null;
  their_state: string | null;
}

/** Decides what `me` may do in the private conversation with `peerId`. Used for display and for enforcement. */
export async function privateAccess(
  me: PersonRow,
  peerId: string
): Promise<{ person: Person; block: DmBlock; mediaBlock: MediaBlock; request: boolean; awaiting: boolean }> {
  if (peerId === me.id) throw new Refusal(400, 'bad_request');
  const [peer] = await query<PeerRow>(sql`
    select ${PERSON}, p.dm_closed, p.block_media,
      exists (select 1 from ignores where owner_id = ${me.id}::uuid and target_id = p.id) as i_ignore,
      exists (select 1 from ignores where owner_id = p.id and target_id = ${me.id}::uuid) as ignores_me,
      (select state from threads where owner_id = ${me.id}::uuid and peer_id = p.id) as my_state,
      (select state from threads where owner_id = p.id and peer_id = ${me.id}::uuid) as their_state
    from people p where p.id = ${peerId}::uuid`);
  if (!peer) throw new Refusal(404, 'not_found');

  let block: DmBlock = null;
  if (peer.i_ignore) block = 'ignoredByMe';
  else if (me.dm_closed) block = 'closedByMe';
  // Being ignored or declined looks the same as closed private messages, so nobody learns which it was.
  else if (peer.ignores_me || peer.dm_closed || (peer.their_state === 'declined' && !isStaff(me.role))) block = 'unavailable';

  let mediaBlock: MediaBlock = null;
  if (me.block_media) mediaBlock = 'disabledByMe';
  else if (peer.block_media) mediaBlock = 'disabledByThem';
  else if (me.role === 'guest' || peer.person.role === 'guest') mediaBlock = 'guest';

  return {
    person: peer.person,
    block,
    mediaBlock,
    request: peer.my_state === 'request',
    awaiting: peer.their_state === 'request',
  };
}
