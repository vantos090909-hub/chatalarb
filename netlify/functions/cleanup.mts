import type { Config } from '@netlify/functions';
import { removeOldGuests } from '../lib/cleanup.js';
import { closeExpired } from '../lib/economy.js';

/** Every hour: ends finished ranks, titles and rentals, and deletes guests who have been away for three days. */
export default async () => {
  await closeExpired();
  const guests = await removeOldGuests(Date.now() + 20_000);
  console.log(`Cleanup finished: ${guests} guests removed`);
};

export const config: Config = { schedule: '@hourly' };
