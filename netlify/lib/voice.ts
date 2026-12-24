import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { canSpeakIn, VOICE_PEOPLE_MAX, VOICE_SPEAKERS_MAX } from '../../shared/rules.js';
import type { Person, SanctionKind, VoiceResponse, VoiceSignal } from '../../shared/types.js';
import { json, Refusal, uuid } from './http.js';
import type { PersonRow } from './identity.js';
import { demandFeature } from './policy.js';
import { PERSON } from './private.js';
import { assertRoom } from './rooms.js';

/** Someone who has not asked for this long is no longer in the voice. */
const HERE = sql.raw(`interval '20 seconds'`);
const SIGNALS_PER_REQUEST = 30;
const SDP_MAX = 12_000;

function readSignals(value: unknown): { to: string; data: VoiceSignal }[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > SIGNALS_PER_REQUEST) throw new Refusal(400, 'bad_request');
  return value.map((entry) => {
    const { link, type, sdp } = entry?.data ?? {};
    if ((type !== 'offer' && type !== 'answer') || typeof sdp !== 'string' || sdp.length > SDP_MAX) throw new Refusal(400, 'bad_request');
    return { to: uuid(entry.to), data: { link: uuid(link), type, sdp } };
  });
}

/**
 * One round of the live voice: keeps the caller's place, passes on what their browser wants to tell the others, and
 * hands back who is there and what is waiting for them. The sound goes straight from browser to browser; a listener
 * plays only the people this list calls speaking, so a mute takes effect within one round.
 */
export async function voice(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  const session = uuid(body.session);
  if (body.leave === true) {
    await query(sql`delete from voice_seats where person_id = ${me.id}::uuid and session = ${session}::uuid`);
    return json({ left: true });
  }
  demandFeature(me, 'voice');
  const room = await assertRoom(me, body.room);
  const signals = readSignals(body.signals);

  const sanctions = me.role === 'owner' ? [] : await query<{ kind: SanctionKind }>(sql`
    select kind from room_sanctions where room_id in (${room.id}, '*') and person_id = ${me.id}::uuid and until > now()`);
  if (sanctions.some(({ kind }) => kind === 'kick')) throw new Refusal(422, 'kicked');

  let refused: VoiceResponse['refused'] = null;
  if (body.speak === true) {
    if (sanctions.length > 0) refused = 'muted';
    else if (!canSpeakIn(me, room)) refused = 'voice_off';
  }
  const wants = body.speak === true && refused === null;
  const first = me.role === 'owner';

  // One row lock for the room, so the limits hold when several people press at once.
  const [seat] = await query<{ speaking: boolean }>(sql`
    with place as (select id from rooms where id = ${room.id} for update),
    others as (
      select count(*) as people, count(*) filter (where speaking) as speakers from voice_seats, place
      where room_id = place.id and person_id <> ${me.id}::uuid and seen_at > now() - ${HERE}
    )
    insert into voice_seats as s (person_id, room_id, session, speaking)
    select ${me.id}::uuid, ${room.id}, ${session}::uuid, ${wants}::boolean and (${first}::boolean or others.speakers < ${VOICE_SPEAKERS_MAX}::int)
    from others where ${first}::boolean or others.people < ${VOICE_PEOPLE_MAX}::int
    on conflict (person_id) do update set
      room_id = excluded.room_id, session = excluded.session, speaking = excluded.speaking, seen_at = now()
      where ${body.join === true}::boolean or s.session = excluded.session
    returning speaking`);
  if (!seat) {
    const [other] = await query<{ session: string }>(sql`select session from voice_seats where person_id = ${me.id}::uuid`);
    throw new Refusal(422, other && other.session !== session && body.join !== true ? 'voice_moved' : 'voice_crowded');
  }
  if (wants && !seat.speaking) refused = 'voice_full';

  if (signals.length > 0) {
    await query(sql`
      insert into voice_signals (from_session, to_session, data)
      select ${session}::uuid, s.session, t.data
      from jsonb_to_recordset(${JSON.stringify(signals)}::jsonb) as t("to" uuid, data jsonb)
      join voice_seats s on s.session = t."to" and s.room_id = ${room.id} and s.seen_at > now() - ${HERE}`);
  }
  const [waiting, seats] = await Promise.all([
    query<{ id: number; from: string; data: VoiceSignal; mine: boolean }>(sql`
      delete from voice_signals where to_session = ${session}::uuid or created_at < now() - interval '1 minute'
      returning id, from_session as "from", data, to_session = ${session}::uuid as mine`),
    query<{ person: Person; session: string; speaking: boolean; ignored: boolean }>(sql`
      select ${PERSON}, s.session, s.speaking,
        exists (select 1 from ignores where owner_id = ${me.id}::uuid and target_id = p.id) as ignored
      from voice_seats s join people p on p.id = s.person_id
      where s.room_id = ${room.id} and s.seen_at > now() - ${HERE}
      order by s.speaking desc, p.points desc limit 60`),
  ]);
  return json({
    seats,
    signals: waiting
      .filter((row) => row.mine)
      .sort((a, b) => a.id - b.id)
      .map(({ from, data }) => ({ from, data })),
    speaking: seat.speaking,
    refused,
  } satisfies VoiceResponse);
}

/** How many are in a room's voice now, for people who have not joined it. */
export async function countVoice(me: PersonRow, roomId: string): Promise<{ people: number; speakers: number }> {
  if (me.role !== 'owner' && !me.policy.features.voice) return { people: 0, speakers: 0 };
  const [row] = await query<{ people: number; speakers: number }>(sql`
    select count(*)::int as people, count(*) filter (where speaking)::int as speakers from voice_seats
    where room_id = ${roomId} and seen_at > now() - ${HERE}`);
  return row;
}
