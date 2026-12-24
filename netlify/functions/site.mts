import type { Config } from '@netlify/functions';
import { failure, json } from '../lib/http.js';
import { readApp, readEntryLook } from '../lib/site.js';

/** The name and look of the chat, which the entry screen needs before anyone signs in. */
export default async () => {
  try {
    const [look, app] = await Promise.all([readEntryLook(), readApp()]);
    return json({ look, app });
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = { path: '/api/site', method: 'GET' };
