import type { Config } from '@netlify/functions';
import { failure, json, readBody } from '../lib/http.js';
import { createGuest } from '../lib/identity.js';

export default async (req: Request) => {
  try {
    return json(await createGuest(await readBody(req)), 201);
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = {
  path: '/api/guest',
  method: 'POST',
  rateLimit: { windowSize: 60, windowLimit: 20, aggregateBy: ['ip', 'domain'] },
};
