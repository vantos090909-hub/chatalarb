import { createHash, randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { APP_NAME_MAX, DEFAULT_APP, ICON_SIZES, type AppIdentity } from '../../shared/app.js';
import { DEFAULT_STATIONS, STATION_COUNTRIES, STATION_NAME_MAX, STATIONS_LIMIT, type Station } from '../../shared/radio.js';
import { displayOf, type Policy } from '../../shared/permissions.js';
import { CONTACT_MAX, isOwner, ROOM_COLORS, type RoomPart } from '../../shared/rules.js';
import { DEFAULT_TONES, TONE_EVENTS, TONES, type ToneEvent, type Tones } from '../../shared/tones.js';
import type { Room } from '../../shared/rooms.js';
import type { ContactMessage, Look, Person, SiteSetup } from '../../shared/types.js';
import { note } from './audit.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { finishedUpload, removeMedia } from './media.js';
import { demand, demandFeature } from './policy.js';
import { PERSON } from './private.js';
import { assertMayCustomize } from './rooms.js';

const CONTACTS_PER_HOUR = 5;
const PLAIN: Look = { color: null, imageId: null };

async function readSetting<T>(key: string): Promise<T | null> {
  const [row] = await query<{ value: T }>(sql`select value from app_settings where key = ${key}`);
  return row?.value ?? null;
}

const saveSetting = (key: string, value: unknown) => query(sql`
  insert into app_settings (key, value) values (${key}, ${JSON.stringify(value)}::jsonb)
  on conflict (key) do update set value = excluded.value, changed_at = now()`);

export async function readRoomLook(roomId: string): Promise<Look | null> {
  const [row] = await query<Look>(sql`
    select color, image_id as "imageId" from room_looks where room_id = ${roomId}`);
  return row ?? null;
}

/** A colour from the list and a finished upload; whatever the request leaves out stays as it was. */
async function nextLook(me: PersonRow, body: Record<string, unknown>, current: Look, roomId?: string): Promise<Look> {
  const next = { ...current };
  if (body.color !== undefined) {
    if (body.color !== null && !ROOM_COLORS.some(({ value }) => value === body.color)) throw new Refusal(400, 'bad_request');
    next.color = body.color as string | null;
  }
  if (body.image !== undefined) {
    next.imageId = body.image === null ? null : (await finishedUpload(me, uuid(body.image), 'backdrop', { roomId })).id;
  }
  return next;
}

export async function saveRoomLook(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const parts: RoomPart[] = [];
  if (body.color !== undefined) parts.push('color');
  if (body.image !== undefined) parts.push('image');
  if (parts.length === 0) throw new Refusal(400, 'bad_request');
  const { id: roomId } = await assertMayCustomize(me, body.room, ...parts);
  const current = (await readRoomLook(roomId)) ?? PLAIN;
  const look = await nextLook(me, body, current, roomId);
  await query(sql`
    insert into room_looks (room_id, color, image_id, changed_by)
    values (${roomId}, ${look.color}, ${look.imageId}::uuid, ${me.id}::uuid)
    on conflict (room_id) do update
      set color = excluded.color, image_id = excluded.image_id, changed_by = excluded.changed_by, changed_at = now()`);
  if (current.imageId !== look.imageId) await removeMedia([current.imageId]);
  await note(me, 'roomStyled', { roomId });
  return json({ look });
}

export const readEntryLook = async (): Promise<Look> => (await readSetting<Look>('entry')) ?? PLAIN;

export async function saveEntryLook(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'site');
  const current = await readEntryLook();
  const look = await nextLook(me, body, current);
  await saveSetting('entry', look);
  await note(me, 'entry');
  if (current.imageId !== look.imageId) await removeMedia([current.imageId]);
  return json({ look });
}

export const readApp = async (): Promise<AppIdentity> => ({ ...DEFAULT_APP, ...(await readSetting<Partial<AppIdentity>>('app')) });

/** The name, the icon and the opening map. Whatever the request leaves out stays as it was. */
export async function saveApp(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  if (!isOwner(me.role)) throw new Refusal(422, 'owner_only');
  const current = await readApp();
  const next = { ...current };
  const changes: string[] = [];
  if (body.name !== undefined) {
    const name = cleanText(body.name, APP_NAME_MAX).replace(/\s+/g, ' ');
    if (!name) throw new Refusal(400, 'bad_request');
    next.name = name;
    changes.push(`الاسم «${name}»`);
  }
  if (body.icons === null) {
    next.icons = null;
    changes.push('الأيقونة الأصلية');
  } else if (body.icons !== undefined) {
    const given = body.icons as Record<string, unknown>;
    const uploads = ICON_SIZES.map(async (size) => [size, (await finishedUpload(me, uuid(given[size]), 'icon')).id]);
    next.icons = Object.fromEntries(await Promise.all(uploads));
    changes.push('أيقونة جديدة');
  }
  if (typeof body.splash === 'boolean') {
    next.splash = body.splash;
    changes.push(body.splash ? 'تشغيل خريطة الافتتاح' : 'إيقاف خريطة الافتتاح');
  }
  if (changes.length === 0) throw new Refusal(400, 'bad_request');
  await saveSetting('app', next);
  await note(me, 'app', { note: changes.join('، ') });
  if (body.icons !== undefined && current.icons) await removeMedia(Object.values(current.icons));
  return json({ app: next });
}

/** Rooms, sounds and what is switched on for the browser, or null while the version it holds is current. */
export async function siteSetup(rooms: Room[], policy: Policy, known: string | null): Promise<SiteSetup | null> {
  const [savedTones, app] = await Promise.all([readSetting<Partial<Tones>>('tones'), readApp()]);
  const tones: Tones = { ...DEFAULT_TONES, ...savedTones };
  const display = displayOf(policy);
  const version = createHash('sha1').update(JSON.stringify([rooms, tones, display, app])).digest('hex').slice(0, 12);
  return version === known ? null : { version, rooms, tones, display, app };
}

export async function saveTones(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'site');
  const tones = Object.fromEntries(
    Object.keys(TONE_EVENTS).map((event) => {
      const tone = body[event];
      if (tone !== null && !(typeof tone === 'string' && Object.hasOwn(TONES, tone))) throw new Refusal(400, 'bad_request');
      return [event as ToneEvent, tone];
    })
  );
  await saveSetting('tones', tones);
  await note(me, 'tones');
  return json({ saved: true });
}

export async function readRadio(): Promise<Response> {
  return json({ stations: (await readSetting<Station[]>('radio')) ?? DEFAULT_STATIONS });
}

/** Saves the whole list at once. An empty list brings the original stations back. */
export async function saveRadio(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'site');
  if (!Array.isArray(body.stations) || body.stations.length > STATIONS_LIMIT) throw new Refusal(400, 'bad_request');
  const stations = body.stations.map((entry: Record<string, unknown> | null): Station => {
    const name = cleanText(entry?.name, STATION_NAME_MAX);
    const country = STATION_COUNTRIES.find(({ id }) => id === entry?.country)?.id;
    const url = cleanText(entry?.url, 500);
    if (!name || !country) throw new Refusal(400, 'bad_station');
    // Browsers block sound from http:// addresses on a secure page.
    if (!URL.canParse(url) || new URL(url).protocol !== 'https:') throw new Refusal(400, 'bad_station');
    return { id: typeof entry?.id === 'string' && /^[\w-]{1,40}$/.test(entry.id) ? entry.id : randomUUID(), name, country, url };
  });
  if (stations.length === 0) await query(sql`delete from app_settings where key = 'radio'`);
  else await saveSetting('radio', stations);
  await note(me, 'radio', { note: stations.map(({ name }) => name).join('، ').slice(0, 300) });
  return readRadio();
}

export async function sendContact(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demandFeature(me, 'contact');
  const text = cleanText(body.text, CONTACT_MAX);
  if (!text) throw new Refusal(400, 'bad_request');
  const sent = await query(sql`
    insert into contact_messages (person_id, body) select ${me.id}::uuid, ${text}
    where (select count(*) from contact_messages
      where person_id = ${me.id}::uuid and created_at > now() - interval '1 hour') < ${CONTACTS_PER_HOUR}
    returning id`);
  if (sent.length === 0) throw new Refusal(429, 'slow_down');
  return json({ sent: true }, 201);
}

export async function readContacts(me: PersonRow): Promise<Response> {
  demand(me, 'contacts');
  const rows = await query<{ id: string; person: Person; body: string; created_at: string | Date }>(sql`
    select c.id, ${PERSON}, c.body, c.created_at from contact_messages c join people p on p.id = c.person_id
    where c.closed_at is null order by c.created_at desc limit 100`);
  return json({
    contacts: rows.map((row): ContactMessage => ({
      id: row.id,
      person: row.person,
      text: row.body,
      createdAt: new Date(row.created_at).toISOString(),
    })),
  });
}

/** Closes a contact message, with an answer that reaches its writer as a notice, or without one. */
export async function closeContact(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'contacts');
  const reply = cleanText(body.reply ?? '', CONTACT_MAX);
  const closed = await query(sql`
    with closed as (
      update contact_messages set closed_at = now() where id = ${id}::uuid and closed_at is null returning person_id
    ), told as (
      insert into notices (person_id, kind, actor_id, body)
      select person_id, 'reply', ${me.id}::uuid, ${reply} from closed where ${reply !== ''}::boolean
    )
    select person_id from closed`);
  if (closed.length === 0) throw new Refusal(404, 'not_found');
  return json({ closed: true });
}
