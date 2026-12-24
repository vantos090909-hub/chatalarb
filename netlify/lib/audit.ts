import { sql } from 'drizzle-orm';
import { query } from '../../db/index.js';
import type { OperationKind } from '../../shared/types.js';

interface Details {
  target?: string | null;
  roomId?: string | null;
  note?: string;
  until?: string | null;
}

/** Writes one line into the record. The actor is null when the automatic system did it. */
export async function note(
  actor: { id: string } | null,
  kind: OperationKind,
  { target = null, roomId = null, note: text = '', until = null }: Details = {}
): Promise<void> {
  await query(sql`
    insert into operations (kind, actor_id, target_id, room_id, note, until)
    values (${kind}, ${actor?.id ?? null}::uuid, ${target}::uuid, ${roomId}, ${text}, ${until}::timestamptz)`);
}
