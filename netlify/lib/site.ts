import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { DEFAULT_STATIONS, STATION_COUNTRIES, STATION_NAME_MAX, STATIONS_LIMIT, type Station } from '../../shared/radio.js';
import { canManageMembers, CONTACT_MAX, ROOM_COLORS } from '../../shared/rules.js';
import type { ContactMessage, Look, Person } from '../../shared/types.js';
import { cleanText, json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { finishedUpload, removeMedia } from './media.js';
import { PERSON } from './private.js';
import { assertMayStyle } from './rooms.js';

const CONTACTS_PER_HOUR = 5;
const PLAIN: Look = { color: null, imageId: null };

function assertOwner(me: PersonRow) {
  if (!canManageMembers(me.role)) throw new Refusal(422, 'owner_only');
}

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
  const roomId = assertMayStyle(me, body.room);
  const current = (await readRoomLook(roomId)) ?? PLAIN;
  const look = await nextLook(me, body, current, roomId);
  await query(sql`
    insert into room_looks (room_id, color, image_id, changed_by)
    values (${roomId}, ${look.color}, ${look.imageId}::uuid, ${me.id}::uuid)
    on conflict (room_id) do update
      set color = excluded.color, image_id = excluded.image_id, changed_by = excluded.changed_by, changed_at = now()`);
  if (current.imageId !== look.imageId) await removeMedia([current.imageId]);
  return json({ look });
}

export const readEntryLook = async (): Promise<Look> => (await readSetting<Look>('entry')) ?? PLAIN;

export async function saveEntryLook(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  assertOwner(me);
  const current = await readEntryLook();
  const look = await nextLook(me, body, current);
  await saveSetting('entry', look);
  if (current.imageId !== look.imageId) await removeMedia([current.imageId]);
  return json({ look });
}

export async function readRadio(): Promise<Response> {
  return json({ stations: (await readSetting<Station[]>('radio')) ?? DEFAULT_STATIONS });
}

/** Saves the whole list at once. An empty list brings the original stations back. */
export async function saveRadio(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  assertOwner(me);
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
  return readRadio();
}

export async function sendContact(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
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
  assertOwner(me);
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
  assertOwner(me);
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
