import { randomUUID } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import {
  canDecorateProfile,
  canEnter,
  canHaveSong,
  canPost,
  CHUNK_BYTES,
  isOwner,
  kindAllowedFor,
  MEDIA_LIMITS,
  mediaKindOf,
} from '../../shared/rules.js';
import { can } from '../../shared/permissions.js';
import type { MediaPurpose, MessageKind } from '../../shared/types.js';
import { json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { demand, demandFeature, denied } from './policy.js';
import { privateAccess } from './private.js';
import { assertMayCustomize, assertMayWrite, awaitsPassword, findRoom } from './rooms.js';

const UPLOADS_PER_HOUR = 40;

export interface MediaRow {
  id: string;
  owner_id: string;
  recipient_id: string | null;
  room_id: string | null;
  purpose: MediaPurpose;
  kind: 'image' | 'video' | 'audio';
  content_type: string;
  size: number;
  chunks: number;
}

// Previews work on a copy of the database, so their files stay apart from the live ones too.
const store = () =>
  getStore({
    name: Netlify.context?.deploy.context === 'production' ? 'chat-media' : 'chat-media-preview',
    consistency: 'strong',
  });

const chunkKey = (id: string, index: number) => `${id}/${index}`;

/** True for files an open abuse report still needs. Expects `media` in the query. */
export const REPORTED = sql`exists (
  select 1 from reports r where r.resolved_at is null and media.id = any(r.media_ids))`;

export async function startUpload(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const purpose = body.purpose as MediaPurpose;
  const contentType = String(body.type ?? '').split(';')[0].trim().toLowerCase();
  const kind = mediaKindOf(contentType);
  const size = Number(body.size);

  if (!['dm', 'room', 'song', 'story', 'avatar', 'backdrop', 'icon'].includes(purpose)) throw new Refusal(400, 'bad_request');
  if (!kind || !kindAllowedFor(purpose, kind)) throw new Refusal(415, 'file_type');
  if (!Number.isInteger(size) || size <= 0) throw new Refusal(400, 'bad_request');
  if (size > MEDIA_LIMITS[kind]) throw new Refusal(413, `too_big_${kind}`);

  let recipient: string | null = null;
  let roomId: string | null = null;
  if (purpose === 'room') {
    roomId = await assertMayWrite(me, body.roomId);
    assertMayPostInRoom(me, kind);
  } else if (purpose === 'backdrop') {
    // Without a room it is the background of the entry screen.
    if (body.roomId === undefined) {
      demand(me, 'site');
    } else roomId = (await assertMayCustomize(me, body.roomId, 'image')).id;
  } else if (purpose === 'icon') {
    if (!isOwner(me.role)) throw new Refusal(422, 'owner_only');
  } else if (purpose === 'song') {
    demandFeature(me, 'songs');
    if (!canHaveSong(me)) throw new Refusal(422, 'song_role');
  } else if (purpose === 'dm') {
    recipient = uuid(body.to);
    await assertMayPost(me, recipient, kind);
  } else if (!canDecorateProfile(me)) {
    throw new Refusal(422, 'level_required');
  }

  const [recent] = await query<{ count: number }>(sql`
    select count(*)::int as count from media
    where owner_id = ${me.id}::uuid and created_at > now() - interval '1 hour'`);
  if (me.role !== 'owner' && recent.count >= UPLOADS_PER_HOUR) throw new Refusal(429, 'slow_down');

  const id = randomUUID();
  await query(sql`
    insert into media (id, owner_id, recipient_id, room_id, purpose, kind, content_type, size, chunks)
    values (${id}::uuid, ${me.id}::uuid, ${recipient}::uuid, ${roomId}, ${purpose}, ${kind}, ${contentType}, ${size},
            ${Math.ceil(size / CHUNK_BYTES)})`);
  return json({ id }, 201);
}

export function assertMayPostInRoom(me: PersonRow, kind: 'image' | 'video' | 'audio'): void {
  if (canPost(me, 'room', kind)) return;
  const { features, members, mediaLevel } = me.policy;
  const switchedOn = features.roomMedia && members[({ image: 'images', video: 'video', audio: 'audio' } as const)[kind]];
  if (me.role !== 'guest' && switchedOn) throw new Refusal(422, 'room_media_level', { level: mediaLevel });
  throw denied(me, 'media_off');
}

export async function assertMayPost(me: PersonRow, recipient: string, kind: MessageKind): Promise<void> {
  const access = await privateAccess(me, recipient);
  if (access.block === 'notAllowed') throw denied(me, 'private_off');
  if (access.block) throw new Refusal(422, `private_${access.block}`);
  if (kind === 'text') return;
  if (!canPost(me, 'private', kind)) throw denied(me, 'media_off');
  if (access.mediaBlock === 'guest') {
    if (kind !== 'audio') throw new Refusal(422, 'guest_receive');
  } else if (access.mediaBlock) {
    throw new Refusal(422, 'media_disabled');
  }
}

export async function storeChunk(me: PersonRow, id: string, index: number, req: Request): Promise<Response> {
  const [row] = await query<MediaRow>(
    sql`select * from media where id = ${id}::uuid and owner_id = ${me.id}::uuid and uploaded <> (1 << chunks) - 1`
  );
  if (!row || !Number.isInteger(index) || index < 0 || index >= row.chunks) throw new Refusal(404, 'not_found');

  const data = await req.arrayBuffer();
  const expected = index === row.chunks - 1 ? row.size - index * CHUNK_BYTES : CHUNK_BYTES;
  if (data.byteLength !== expected) throw new Refusal(400, 'bad_request');

  await store().set(chunkKey(id, index), data);
  await query(sql`update media set uploaded = uploaded | (1 << ${index}::int) where id = ${id}::uuid`);
  return json({ stored: true });
}

/** The caller's fully uploaded file, for attaching to a message, song or story. */
export async function finishedUpload(
  me: PersonRow,
  id: string,
  purpose: MediaPurpose,
  destination: { recipient?: string; roomId?: string } = {}
): Promise<MediaRow> {
  const [row] = await query<MediaRow>(sql`
    select * from media
    where id = ${id}::uuid and owner_id = ${me.id}::uuid and purpose = ${purpose}
      and recipient_id is not distinct from ${destination.recipient ?? null}::uuid
      and room_id is not distinct from ${destination.roomId ?? null}
      and uploaded = (1 << chunks) - 1`);
  if (!row) throw new Refusal(400, 'upload_incomplete');
  return row;
}

export async function serveMedia(me: PersonRow, id: string): Promise<Response> {
  const [row] = await query<MediaRow & { evidence: boolean }>(sql`
    select *, ${can(me, 'reports')}::boolean and ${REPORTED} as evidence from media
    where id = ${id}::uuid and uploaded = (1 << chunks) - 1
      and (purpose <> 'dm'
        or (${me.id}::uuid in (owner_id, recipient_id) and not exists (select 1 from messages where media_id = media.id and view_once))
        or ${can(me, 'watch')}::boolean or (${can(me, 'reports')}::boolean and ${REPORTED}))`);
  const room = await findRoom(row?.room_id);
  const inside = !row?.room_id || row.evidence || (room && canEnter(me, room) && !(await awaitsPassword(me, room)));
  if (!row || !inside) throw new Refusal(404, 'not_found');
  return fileResponse(row, { 'Cache-Control': 'private, no-store', 'Content-Disposition': 'attachment' });
}

/**
 * Profile pictures, backgrounds and the icon load as plain images and are cached. Everyone may see them:
 * the entry screen shows its background before anyone signs in. A new picture always has a new address.
 */
export async function servePicture(id: string): Promise<Response> {
  const [row] = await query<MediaRow>(sql`
    select m.* from media m where m.id = ${id}::uuid and (
      exists (select 1 from people where avatar_media_id = m.id)
      or exists (select 1 from room_looks where image_id = m.id)
      or exists (select 1 from app_settings where key = 'entry' and value->>'imageId' = m.id::text)
      or exists (select 1 from app_settings where key = 'app'
        and m.id::text in (value->'icons'->>'any512', value->'icons'->>'any192', value->'icons'->>'maskable512')))`);
  if (!row) throw new Refusal(404, 'not_found');
  return fileResponse(row, {
    'Cache-Control': 'public, max-age=86400',
    'Netlify-CDN-Cache-Control': 'public, max-age=86400, durable',
  });
}

/** Streams a stored file. `done` runs once all of it has been read. */
export function fileResponse(row: MediaRow, headers: Record<string, string>, done?: () => Promise<void>): Response {
  const files = store();
  let next = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const chunk = await files.get(chunkKey(row.id, next), { type: 'arrayBuffer' });
      if (!chunk) return controller.error(new Error(`Media ${row.id} is missing chunk ${next}`));
      next += 1;
      controller.enqueue(new Uint8Array(chunk));
      if (next < row.chunks) return;
      // The file has been handed over by now; a failure here must not spoil it, and the hourly cleanup tries again.
      await done?.().catch((error) => console.error('Could not delete an opened file', error));
      controller.close();
    },
  });
  return new Response(body, {
    headers: { 'Content-Type': row.content_type, 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

/** Removes files whose records are already gone. A leftover file is unreachable, so failures are only logged. */
export async function removeFiles(rows: { id: string; chunks: number }[]): Promise<void> {
  const files = store();
  const keys = rows.flatMap(({ id, chunks }) => Array.from({ length: chunks }, (_, i) => chunkKey(id, i)));
  const results = await Promise.allSettled(keys.map((key) => files.delete(key)));
  for (const result of results) {
    if (result.status === 'rejected') console.error('Could not delete a media file', result.reason);
  }
}

export async function removeMedia(ids: (string | null)[]): Promise<void> {
  for (const id of ids) {
    if (!id) continue;
    await removeFiles(await query(sql`delete from media where id = ${id}::uuid and not ${REPORTED} returning id, chunks`));
  }
}
