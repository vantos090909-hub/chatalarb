import type { Config } from '@netlify/functions';
import { clearClosedRooms, clearLooseFiles, clearOldComments, removeOldGuests } from '../lib/cleanup.js';
import { closeExpired } from '../lib/economy.js';
import { currentPolicy } from '../lib/policy.js';

/** Every hour: ends finished ranks, titles and rentals, deletes guests who have been away for three days, empties deleted rooms, and drops comments with their stories. */
export default async () => {
  await closeExpired();
  // The owner can switch the guest cleanup off in the permission matrix.
  const { autoClean } = (await currentPolicy()).guests;
  const guests = autoClean ? await removeOldGuests(Date.now() + 15_000) : 0;
  await clearClosedRooms(Date.now() + 8_000);
  await clearLooseFiles();
  await clearOldComments();
  console.log(`Cleanup finished: ${guests} guests removed`);
};

export const config: Config = { schedule: '@hourly' };
