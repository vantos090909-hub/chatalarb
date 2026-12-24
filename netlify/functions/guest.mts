import type { Config, Context } from '@netlify/functions';
import { networkOf } from '../lib/bans.js';
import { failure, json, readBody } from '../lib/http.js';
import { createGuest } from '../lib/identity.js';

export default async (req: Request, context: Context) => {
  try {
    return json(await createGuest(await readBody(req), networkOf(context.ip)), 201);
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = {
  path: '/api/guest',
  method: 'POST',
  rateLimit: { windowSize: 60, windowLimit: 20, aggregateBy: ['ip', 'domain'] },
};
