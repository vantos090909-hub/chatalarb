import { drizzle } from 'drizzle-orm/netlify-db';
import type { SQL } from 'drizzle-orm';

// Netlify picks the HTTP or the socket driver at run time; both run a statement the same way.
let client: { execute(statement: SQL): PromiseLike<unknown> } | undefined;

/** Runs one statement and returns its rows. Multi-step writes use a single statement, so each is atomic. */
export async function query<T>(statement: SQL): Promise<T[]> {
  client ??= drizzle() as { execute(statement: SQL): PromiseLike<unknown> };
  const result = await client.execute(statement);
  return (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as T[];
}
