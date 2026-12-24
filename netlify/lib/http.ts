/**
 * An expected refusal. The browser turns the code into an Arabic message.
 * Refused actions use 422 rather than 403: `netlify dev` retries a 403 on other paths and reports a 404.
 */
export class Refusal extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    /** Sent along with the code. */
    readonly detail: Record<string, unknown> = {}
  ) {
    super(code);
  }
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function failure(error: unknown): Response {
  if (error instanceof Refusal) return json({ ...error.detail, error: error.code }, error.status);
  console.error('Unexpected API failure', error);
  return json({ error: 'server_error' }, 500);
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refusal(400, 'bad_request');
  return body as Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function uuid(value: unknown): string {
  if (typeof value !== 'string' || !UUID.test(value)) throw new Refusal(400, 'bad_request');
  return value.toLowerCase();
}

/** Trims, drops control characters, and refuses text over the limit. */
export function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') throw new Refusal(400, 'bad_request');
  const text = value.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
  if (text.length > max) throw new Refusal(400, 'too_long');
  return text;
}
