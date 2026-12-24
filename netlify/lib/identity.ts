import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { foldArabic } from '../../shared/rooms.js';
import { countryName } from '../../shared/countries.js';
import { NAME_MAX, NEW_MEMBER_POINTS, PLAIN_NAME } from '../../shared/rules.js';
import type { Award, Gender, Role, Title } from '../../shared/types.js';
import { closeExpired } from './economy.js';
import { Refusal } from './http.js';
import { isBanned } from './terms.js';

export interface PersonRow {
  id: string;
  /** The rank in force now: a rank past its end already reads as member. */
  role: Role;
  role_expires_at: string | Date | null;
  /** The royal title in force now. */
  title: Title | null;
  title_expires_at: string | Date | null;
  awards: Award[];
  /** Rooms rented now. */
  adminOf: string[];
  gender: Gender;
  name: string;
  points: number;
  dm_closed: boolean;
  block_media: boolean;
  hide_friends: boolean;
  sound_on: boolean;
  name_color: string | null;
  text_color: string | null;
  country: string | null;
  avatar_media_id: string | null;
  song_media_id: string | null;
  story_media_id: string | null;
}

interface AuthUser {
  id: string;
  email?: string;
  email_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
}

const COLUMNS = sql.raw(
  `id, case when role_expires_at <= now() then 'member' else role end as role, role_expires_at, gender,
   case when title_expires_at <= now() then null else title end as title, title_expires_at, to_json(awards) as awards,
   (select coalesce(json_agg(r.room_id), '[]') from room_rentals r
     where r.tenant_id = people.id and r.ends_at > now()) as "adminOf",
   name, points, dm_closed, block_media, hide_friends, sound_on, name_color, text_color, country,
   avatar_media_id, song_media_id, story_media_id`
);
const VERIFIED_FOR_MS = 5 * 60_000;
// Only saves repeat calls to Supabase Auth; losing it costs one extra request.
const verified = new Map<string, { user: AuthUser; until: number }>();

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

function supabase() {
  const address = Netlify.env.get('VITE_SUPABASE_URL')?.trim();
  const key = Netlify.env.get('VITE_SUPABASE_ANON_KEY')?.trim();
  if (!address || !key) throw new Refusal(503, 'members_unavailable');
  return { origin: new URL(address).origin, key };
}

function expiryOf(token: string): number {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    return Number(payload.exp) * 1000 || 0;
  } catch {
    return 0;
  }
}

async function verify(token: string): Promise<AuthUser> {
  const key = hash(token);
  const known = verified.get(key);
  if (known && known.until > Date.now()) return known.user;

  const { origin, key: apikey } = supabase();
  const response = await fetch(`${origin}/auth/v1/user`, {
    headers: { apikey, Authorization: `Bearer ${token}` },
  });
  if (response.status === 401 || response.status === 403) throw new Refusal(401, 'session_expired');
  if (!response.ok) throw new Refusal(503, 'members_unavailable');
  const user = (await response.json()) as AuthUser;

  if (verified.size > 5000) verified.clear();
  verified.set(key, { user, until: Math.min(Date.now() + VERIFIED_FOR_MS, expiryOf(token)) });
  return user;
}

/** The owner is whoever signs in with the confirmed address in CHAT_OWNER_EMAIL, and nobody else. */
function isOwner(user: AuthUser): boolean {
  const owner = Netlify.env.get('CHAT_OWNER_EMAIL')?.trim().toLowerCase();
  return Boolean(owner && user.email_confirmed_at && user.email?.toLowerCase() === owner);
}

export function cleanName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

/** A known country code, or null. */
export const cleanCountry = (value: unknown): string | null =>
  typeof value === 'string' && countryName(value) ? value : null;

export const cleanGender = (value: unknown): Gender => (value === 'male' || value === 'female' ? value : null);

/** Member names are unique, so a taken name gets a number after it. */
async function createMember(user: AuthUser, token: string): Promise<PersonRow> {
  const { origin, key } = supabase();
  // Accounts opened before the chat had its own records keep the name and standing they had.
  const previous = await fetch(`${origin}/rest/v1/profiles?id=eq.${user.id}&select=username,role,points`, {
    headers: { apikey: key, Authorization: `Bearer ${token}` },
  })
    .then(async (r) => (r.ok ? ((await r.json()) as { username?: string; role?: string; points?: number }[])[0] : undefined))
    .catch(() => undefined);

  const meta = user.user_metadata ?? {};
  const chosen =
    cleanName(previous?.username) || cleanName(meta.username) || cleanName(meta.full_name) || cleanName(meta.name);
  const wanted = chosen && !(await isBanned(chosen)) ? chosen : 'عضو';
  const role: Role = previous?.role === 'vip' || previous?.role === 'admin' ? previous.role : 'member';
  const points = Math.max(NEW_MEMBER_POINTS, previous?.points ?? 0);

  for (let attempt = 0; attempt < 6; attempt++) {
    const suffix = attempt === 0 ? '' : ` ${Math.floor(10 ** (attempt + 1) * (1 + Math.random() * 8))}`;
    const name = wanted.slice(0, NAME_MAX - suffix.length) + suffix;
    const [row] = await query<PersonRow>(sql`
      with created as (
        insert into people (id, role, name, name_key, points, country, gender)
        values (${user.id}::uuid, ${role}, ${name}, ${foldArabic(name)}, ${points}, ${cleanCountry(meta.country)},
          ${cleanGender(meta.gender)})
        on conflict do nothing
        returning ${COLUMNS}
      ), noted as (
        insert into operations (kind, target_id, delta, balance) select 'welcome', id, points, points from created
      )
      select * from created`);
    if (row) return row;
    // Another request may have created this member a moment ago.
    const [existing] = await query<PersonRow>(sql`select ${COLUMNS} from people where id = ${user.id}::uuid`);
    if (existing) return existing;
  }
  throw new Refusal(409, 'name_taken');
}

async function member(token: string): Promise<PersonRow> {
  const user = await verify(token);
  const [found] = await query<PersonRow>(sql`select ${COLUMNS} from people where id = ${user.id}::uuid`);
  const person = found ?? (await createMember(user, token));

  const over = (end: string | Date | null) => end !== null && new Date(end).getTime() <= Date.now();
  if (over(person.role_expires_at) || over(person.title_expires_at)) {
    await closeExpired();
    if (over(person.role_expires_at)) person.role_expires_at = null;
    if (over(person.title_expires_at)) person.title_expires_at = null;
  }

  const owner = isOwner(user);
  if (owner === (person.role === 'owner')) return person;
  const role: Role = owner ? 'owner' : 'member';
  await query(sql`update people set role = ${role}, role_expires_at = null where id = ${person.id}::uuid`);
  return { ...person, role, role_expires_at: null };
}

export async function identify(req: Request): Promise<PersonRow> {
  const guestToken = req.headers.get('x-guest-token');
  if (guestToken) {
    const [guest] = await query<PersonRow>(
      sql`select ${COLUMNS} from people where guest_token_hash = ${hash(guestToken)}`
    );
    if (!guest) throw new Refusal(401, 'guest_expired');
    return guest;
  }
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new Refusal(401, 'session_expired');
  return member(token);
}

export async function createGuest({ name: requestedName, country, gender }: Record<string, unknown>): Promise<{ token: string; name: string }> {
  const name = cleanName(requestedName) || `زائر ${Math.floor(100 + Math.random() * 9900)}`;
  const key = foldArabic(name);
  if (!key) throw new Refusal(400, 'bad_name');
  if (!PLAIN_NAME.test(name)) throw new Refusal(422, 'guest_plain_name');
  if (await isBanned(name)) throw new Refusal(422, 'name_banned');
  const token = randomBytes(32).toString('base64url');
  const created = await query(sql`
    insert into people (id, role, name, name_key, points, guest_token_hash, country, gender)
    select ${randomUUID()}::uuid, 'guest', ${name}, ${key}, 0, ${hash(token)}, ${cleanCountry(country)}, ${cleanGender(gender)}
    where not exists (select 1 from people where name_key = ${key} and role <> 'guest')
    returning id`);
  if (created.length === 0) throw new Refusal(409, 'name_taken');
  return { token, name };
}
