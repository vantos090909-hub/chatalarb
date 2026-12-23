import type { Config } from '@netlify/functions';
import { failure, json } from '../lib/http.js';
import { readEntryLook } from '../lib/site.js';

/** What the entry screen needs before anyone signs in. */
export default async () => {
  try {
    return json({ look: await readEntryLook() });
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = { path: '/api/site', method: 'GET' };
