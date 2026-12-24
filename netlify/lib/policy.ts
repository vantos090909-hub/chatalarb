import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import {
  abilitiesOf,
  can,
  GUEST_MESSAGE_MAX,
  GUEST_MESSAGE_OFF,
  POLICY_GROUPS,
  readPolicy,
  type Ability,
  type Feature,
  type Policy,
  type PolicyGroup,
} from '../../shared/permissions.js';
import { isPrivileged } from '../../shared/rules.js';
import type { Role, Title } from '../../shared/types.js';
import { note } from './audit.js';
import { json, Refusal } from './http.js';
import type { PersonRow } from './identity.js';

/** The owner's matrix as it is stored now. Read for every request, so a saved change applies at once. */
export async function currentPolicy(): Promise<Policy> {
  const [row] = await query<{ value: unknown }>(sql`select value from app_settings where key = 'policy'`);
  return readPolicy(row?.value);
}

export const abilities = (person: { role: Role; title: Title | null; points: number }, policy: Policy): Ability[] =>
  abilitiesOf({ role: person.role, points: person.points, privileged: isPrivileged(person) }, policy);

const OWNER_ONLY: Ability[] = ['watch', 'policy'];

/** Refuses anyone without the ability. */
export function demand(me: PersonRow, ability: Ability): void {
  if (!can(me, ability)) throw new Refusal(422, OWNER_ONLY.includes(ability) ? 'owner_only' : 'staff_only');
}

/** The owner keeps using a feature that is switched off for everyone else. */
export function demandFeature(me: PersonRow, feature: Feature): void {
  if (me.role !== 'owner' && !me.policy.features[feature]) throw new Refusal(422, 'feature_off');
}

/** A refusal that comes from the matrix: guests read the owner's own message. */
export const denied = (me: PersonRow, code: string): Refusal =>
  me.role === 'guest'
    ? new Refusal(422, 'guest_denied', { text: me.policy.guests.message ? me.policy.guestMessage : GUEST_MESSAGE_OFF })
    : new Refusal(422, code);

export async function readMatrix(me: PersonRow): Promise<Response> {
  demand(me, 'policy');
  return json({ policy: me.policy });
}

/** Saves the switches the browser changed; whatever it leaves out stays as it was. */
export async function saveMatrix(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'policy');
  const merged: Record<string, unknown> = {
    guestMessage: body.guestMessage ?? me.policy.guestMessage,
    mediaLevel: body.mediaLevel ?? me.policy.mediaLevel,
  };
  if (typeof merged.guestMessage !== 'string') throw new Refusal(400, 'bad_request');
  if (merged.guestMessage.trim().length > GUEST_MESSAGE_MAX) throw new Refusal(400, 'too_long');
  const groups = Object.keys(POLICY_GROUPS) as PolicyGroup[];
  for (const group of groups) merged[group] = { ...me.policy[group], ...(body[group] as object | undefined) };
  const policy = readPolicy(merged);
  if (policy.mediaLevel !== Number(merged.mediaLevel)) throw new Refusal(400, 'bad_level');

  const changes = groups.flatMap((group) => {
    const { label, permissions } = POLICY_GROUPS[group];
    const before = me.policy[group] as Record<string, boolean>;
    return Object.entries(policy[group] as Record<string, boolean>)
      .filter(([key, on]) => before[key] !== on)
      .map(([key, on]) => `${label}: ${(permissions as Record<string, { label: string }>)[key].label} ${on ? '✓' : '✗'}`);
  });
  if (policy.mediaLevel !== me.policy.mediaLevel) changes.push(`مستوى الوسائط: ${policy.mediaLevel}`);
  if (policy.guestMessage !== me.policy.guestMessage) changes.push('نص رسالة المنع');
  if (changes.length > 0) {
    await query(sql`
      insert into app_settings (key, value) values ('policy', ${JSON.stringify(policy)}::jsonb)
      on conflict (key) do update set value = excluded.value, changed_at = now()`);
    await note(me, 'policy', { note: changes.join('، ').slice(0, 500) });
  }
  return json({ policy });
}
