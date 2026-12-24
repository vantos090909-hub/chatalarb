import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { can } from '../../shared/permissions.js';
import { AWARDS, canAward } from '../../shared/rules.js';
import type { Award } from '../../shared/types.js';
import { findPerson } from './economy.js';
import { json, Refusal } from './http.js';
import type { PersonRow } from './identity.js';
import { nameLike, queryPeople } from './people.js';
import { PRESENT, PERSON } from './private.js';

/** Gives one award to a member or a guest, or takes it back. */
export async function changeAward(me: PersonRow, id: string, body: Record<string, unknown>): Promise<Response> {
  const { award, on } = body;
  if (typeof award !== 'string' || !Object.hasOwn(AWARDS, award) || typeof on !== 'boolean') throw new Refusal(400, 'bad_request');
  if (!can(me, 'awards')) throw new Refusal(422, 'staff_only');
  if (!canAward(me, await findPerson(id))) throw new Refusal(422, 'protected');
  await query(sql`
    with old as (
      select id, awards from people
      where id = ${id}::uuid and (role <> 'owner' or ${me.role === 'owner'}::boolean) for update
    ), changed as (
      update people set awards = case when ${on}::boolean
        then array_append(old.awards, ${award}::text) else array_remove(old.awards, ${award}::text) end
      from old where people.id = old.id and (${award}::text = any(old.awards)) <> ${on}::boolean
      returning people.id
    )
    insert into operations (kind, actor_id, target_id, award)
    select ${on ? 'award' : 'awardEnded'}, ${me.id}::uuid, id, ${award}::text from changed`);
  const { awards } = await findPerson(id);
  return json({ awards } satisfies { awards: Award[] });
}

/** Members and guests by name: those with awards first, then whoever is online. */
export async function readAwards(me: PersonRow, search: string): Promise<Response> {
  if (!can(me, 'awards')) throw new Refusal(422, 'staff_only');
  return json({
    people: await queryPeople(sql`
      select ${PERSON} from people p where p.name_key like ${nameLike(search)}
      order by p.awards <> '{}' desc, ${PRESENT} desc, p.points desc, p.name limit 50`),
  });
}
