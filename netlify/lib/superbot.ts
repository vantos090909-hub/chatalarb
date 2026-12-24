import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { can } from '../../shared/permissions.js';
import { isStaff } from '../../shared/rules.js';
import { note } from './audit.js';
import { Refusal } from './http.js';
import type { PersonRow } from './identity.js';
import { denied } from './policy.js';

const LINK =
  /(?:https?:\/\/|www\.)\S+|(?<![\p{L}\p{N}@._-])[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|net|org|info|biz|io|me|ly|gg|tv|cc|xyz|top|site|online|shop|live|link|app|club|vip|win|bet|icu|ru|to|co)(?![\p{L}\p{N}-])(?:\/\S*)?/giu;
/** Invitations to other chats, and shorteners that hide where a link goes. */
const NUISANCE =
  /(?:^|[/.@])(?:t\.me|telegram\.me|telegram\.dog|wa\.me|chat\.whatsapp\.com|discord\.gg|discord\.com\/invite|bit\.ly|tinyurl\.com|goo\.gl|is\.gd|cutt\.ly|rb\.gy|shorturl\.at|t\.ly|ow\.ly|adf\.ly|linktr\.ee)(?:$|[/?#])/i;
const LINKS_PER_MESSAGE = 2;
const REPEATS = 2;
const STRIKES = 3;
const MUTE_MINUTES = 10;

const ownHosts = () =>
  [Netlify.context?.site.url, Netlify.env.get('DEPLOY_PRIME_URL')].flatMap((url) => (url && URL.canParse(url) ? new URL(url).host : []));

/** Links to other places; a link to this chat, such as a profile, is not one. */
function linksIn(text: string): string[] {
  const own = ownHosts();
  return [...text.normalize('NFKC').matchAll(LINK)]
    .map(([link]) => link)
    .filter((link) => {
      const address = /^https?:/i.test(link) ? link : `https://${link}`;
      return !(URL.canParse(address) && own.includes(new URL(address).host));
    });
}

/**
 * Stops links that are not allowed, nuisance links and the same text over and over. Staff are not checked, and the
 * owner least of all. Someone it keeps stopping in a room is muted there for a while.
 */
export async function screen(me: PersonRow, text: string, roomId: string | null, place = 'في الخاص'): Promise<void> {
  if (!text || isStaff(me.role)) return;
  const links = linksIn(text);
  if (links.length > 0 && !can(me, 'links')) throw denied(me, 'links_off');
  if (!me.policy.features.superbot) return;

  let reason: string | null = null;
  if (links.length > LINKS_PER_MESSAGE || links.some((link) => NUISANCE.test(link))) reason = 'bot_link';
  else {
    const [{ count }] = await query<{ count: number }>(sql`
      select (select count(*) from messages
          where sender_id = ${me.id}::uuid and body = ${text} and created_at > now() - interval '1 minute')::int
        + (select count(*) from story_comments
          where author_id = ${me.id}::uuid and body = ${text} and created_at > now() - interval '1 minute')::int as count`);
    if (count >= REPEATS) reason = 'bot_repeat';
  }
  if (!reason) return;

  const label = reason === 'bot_link' ? 'رابط مزعج' : 'تكرار';
  // What someone writes in private stays out of the record.
  await note(null, 'bot', { target: me.id, roomId, note: `${me.name} · ${label}${roomId ? `: ${text.slice(0, 80)}` : ` ${place}`}` });
  if (roomId) {
    const muted = await query<{ until: string | Date }>(sql`
      with placed as (
        insert into room_sanctions (room_id, person_id, kind, until)
        select ${roomId}, ${me.id}::uuid, 'mute', now() + make_interval(mins => ${MUTE_MINUTES}::int)
        where (select count(*) from operations where kind = 'bot' and target_id = ${me.id}::uuid
          and room_id is not null and created_at > now() - interval '10 minutes') >= ${STRIKES}
        on conflict (room_id, person_id, kind) do update set until = greatest(room_sanctions.until, excluded.until)
        returning until
      ), noted as (
        insert into operations (kind, target_id, room_id, until, note)
        select 'mute', ${me.id}::uuid, ${roomId}, until, ${`${me.name} · Superbot`} from placed
      )
      select until from placed`);
    if (muted.length > 0) throw new Refusal(422, 'bot_muted');
  }
  throw new Refusal(422, reason);
}
