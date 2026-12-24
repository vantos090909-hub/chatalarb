import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import { hasBanned, termKey } from '../../shared/filter.js';
import { TERM_MAX, TERMS_LIMIT } from '../../shared/rules.js';
import { note } from './audit.js';
import { cleanText, json, Refusal } from './http.js';
import type { PersonRow } from './identity.js';
import { demand } from './policy.js';

export async function isBanned(text: string): Promise<boolean> {
  if (!text) return false;
  const rows = await query<{ key: string }>(sql`select key from banned_terms`);
  return hasBanned(text, rows.map((row) => row.key));
}

/** Refuses text with a word or link from the owner's list, and returns it otherwise. */
export async function allowed(text: string): Promise<string> {
  if (await isBanned(text)) throw new Refusal(422, 'banned_text');
  return text;
}

export async function readTerms(me: PersonRow): Promise<Response> {
  demand(me, 'terms');
  const rows = await query<{ term: string }>(sql`select term from banned_terms order by created_at desc, term`);
  return json({ terms: rows.map((row) => row.term) });
}

export async function addTerms(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'terms');
  if (!Array.isArray(body.terms) || body.terms.length > 100) throw new Refusal(400, 'bad_request');
  const terms = body.terms
    .map((term) => cleanText(term, TERM_MAX))
    .map((term) => ({ term, key: termKey(term) }))
    .filter(({ key }) => /[\p{L}\p{N}]/u.test(key));
  if (terms.length === 0) throw new Refusal(400, 'bad_term');
  const [{ count }] = await query<{ count: number }>(sql`select count(*)::int as count from banned_terms`);
  if (count + terms.length > TERMS_LIMIT) throw new Refusal(422, 'too_many_terms');
  await query(sql`
    insert into banned_terms (key, term)
    select key, term from jsonb_to_recordset(${JSON.stringify(terms)}::jsonb) as t(key text, term text)
    on conflict do nothing`);
  await note(me, 'terms', { note: `+ ${terms.map(({ term }) => term).join('، ')}`.slice(0, 300) });
  return readTerms(me);
}

export async function removeTerm(me: PersonRow, body: Record<string, unknown>): Promise<Response> {
  demand(me, 'terms');
  const term = cleanText(body.term, TERM_MAX);
  await query(sql`delete from banned_terms where key = ${termKey(term)}`);
  await note(me, 'terms', { note: `- ${term}` });
  return readTerms(me);
}
