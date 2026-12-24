import type { Config, Context } from '@netlify/functions';
import { changeAward, readAwards } from '../lib/awards.js';
import { answerRequest, clearThread, closeThread, deleteMessage, leave, openOnce, send, sync } from '../lib/chat.js';
import { ban, liftBan, networkOf, readBans } from '../lib/bans.js';
import { announce, closeReport, readNews, readReports, removeNews, sendReport } from '../lib/moderation.js';
import { addComment, readStories, removeComment, removeStory } from '../lib/stories.js';
import {
  changeFrame,
  changePoints,
  changeRole,
  changeTitle,
  endRental,
  readOperations,
  readSubscriptions,
  rentRoom,
} from '../lib/economy.js';
import { failure, readBody, Refusal, uuid } from '../lib/http.js';
import { identify, type PersonRow } from '../lib/identity.js';
import { serveMedia, startUpload, storeChunk } from '../lib/media.js';
import {
  changeFriend,
  changeIgnore,
  cleanGuests,
  findPeople,
  readAccount,
  readDirectory,
  readFriends,
  readIgnored,
  readMemberStats,
  readProfile,
  rename,
  renameOther,
  saveProfile,
  saveSettings,
  searchMembers,
} from '../lib/people.js';
import {
  clearRoom,
  enterRoom,
  gift,
  lockRoom,
  pin,
  readControl,
  readManagedRooms,
  removeRoom,
  renameRoom,
  sanction,
  saveRoom,
  setRoomPassword,
} from '../lib/rooms.js';
import { readNotices } from '../lib/notices.js';
import { readMatrix, saveMatrix } from '../lib/policy.js';
import {
  closeContact,
  readContacts,
  readRadio,
  saveApp,
  saveEntryLook,
  saveRadio,
  saveRoomLook,
  saveTones,
  sendContact,
} from '../lib/site.js';
import { addTerms, readTerms, removeTerm } from '../lib/terms.js';
import { voice } from '../lib/voice.js';
import { clearPrivateChat, readMedia, readPrivateChat, readPrivateChats } from '../lib/watch.js';

type Handler = (me: PersonRow, req: Request, url: URL, id: string, part: string) => Promise<Response>;

// Keys are "METHOD path", where :id and :part stand for one path segment each.
const ROUTES: Record<string, Handler> = {
  'GET sync': (me, _req, url) => sync(me, url.searchParams),
  'POST messages': async (me, req) => send(me, await readBody(req)),
  'POST messages/delete': async (me, req) => deleteMessage(me, await readBody(req)),
  'POST messages/open': async (me, req) => openOnce(me, await readBody(req)),
  'POST threads/clear': async (me, req) => clearThread(me, await readBody(req)),
  'POST threads/close': async (me, req) => closeThread(me, await readBody(req)),
  'POST threads/answer': async (me, req) => answerRequest(me, await readBody(req)),
  'POST me/name': async (me, req) => rename(me, await readBody(req)),
  'POST me/settings': async (me, req) => saveSettings(me, await readBody(req)),
  'POST me/profile': async (me, req) => saveProfile(me, await readBody(req)),
  'GET friends': (me) => readFriends(me),
  'POST friends': async (me, req) => changeFriend(me, await readBody(req)),
  'GET stories': (me) => readStories(me),
  'POST stories/:id/comments': async (me, req, _url, id) => addComment(me, id, await readBody(req)),
  'POST stories/:id/remove': (me, _req, _url, id) => removeStory(me, id),
  'POST comments/:id/remove': (me, _req, _url, id) => removeComment(me, id),
  'GET ignored': (me) => readIgnored(me),
  'POST ignored': async (me, req) => changeIgnore(me, await readBody(req)),
  'GET members': (me, _req, url) => searchMembers(me, url.searchParams),
  'GET members/stats': (me) => readMemberStats(me),
  'POST members/clean': (me) => cleanGuests(me),
  'GET bans': (me) => readBans(me),
  'POST bans': async (me, req) => ban(me, await readBody(req)),
  'POST bans/:id/lift': (me, _req, _url, id) => liftBan(me, id),
  'GET watch': (me, _req, url) => readPrivateChats(me, url.searchParams.get('q') ?? ''),
  'GET watch/messages': (me, _req, url) => readPrivateChat(me, url.searchParams),
  'POST watch/clear': async (me, req) => clearPrivateChat(me, await readBody(req)),
  'GET watch/media': (me, _req, url) => readMedia(me, url.searchParams),
  'GET policy': (me) => readMatrix(me),
  'POST policy': async (me, req) => saveMatrix(me, await readBody(req)),
  'GET rooms': (me) => readManagedRooms(me),
  'POST rooms': async (me, req) => saveRoom(me, await readBody(req)),
  'POST rooms/remove': async (me, req) => removeRoom(me, await readBody(req)),
  'POST rooms/lock': async (me, req) => lockRoom(me, await readBody(req)),
  'POST rooms/clear': async (me, req) => clearRoom(me, await readBody(req)),
  'POST tones': async (me, req) => saveTones(me, await readBody(req)),
  'GET search': (me, _req, url) => findPeople(me, url.searchParams),
  'GET account': (_me, _req, url) => readAccount(url.searchParams),
  'GET directory': (_me, _req, url) => readDirectory(url.searchParams.get('list')),
  'GET notices': (me) => readNotices(me),
  'GET news': (me, _req, url) => readNews(me, url.searchParams.get('room')),
  'GET radio': () => readRadio(),
  'POST radio': async (me, req) => saveRadio(me, await readBody(req)),
  'POST entry/look': async (me, req) => saveEntryLook(me, await readBody(req)),
  'POST app': async (me, req) => saveApp(me, await readBody(req)),
  'GET contacts': (me) => readContacts(me),
  'POST contacts': async (me, req) => sendContact(me, await readBody(req)),
  'POST contacts/:id/close': async (me, req, _url, id) => closeContact(me, id, await readBody(req)),
  'GET room': (me, _req, url) => readControl(me, url.searchParams.get('room')),
  'POST room/sanction': async (me, req) => sanction(me, await readBody(req)),
  'POST room/pin': async (me, req) => pin(me, await readBody(req)),
  'POST room/look': async (me, req) => saveRoomLook(me, await readBody(req)),
  'POST room/name': async (me, req) => renameRoom(me, await readBody(req)),
  'POST room/password': async (me, req) => setRoomPassword(me, await readBody(req)),
  'POST room/enter': async (me, req) => enterRoom(me, await readBody(req)),
  'POST leave': (me) => leave(me),
  'POST voice': async (me, req) => voice(me, await readBody(req)),
  'POST room/gift': async (me, req) => gift(me, await readBody(req)),
  'POST rentals': async (me, req) => rentRoom(me, await readBody(req)),
  'POST rentals/end': async (me, req) => endRental(me, await readBody(req)),
  'GET subscriptions': (me) => readSubscriptions(me),
  'GET operations': (me, _req, url) => readOperations(me, url.searchParams),
  'GET terms': (me) => readTerms(me),
  'POST terms': async (me, req) => addTerms(me, await readBody(req)),
  'POST terms/remove': async (me, req) => removeTerm(me, await readBody(req)),
  'GET people/:id': (me, _req, _url, id) => readProfile(me, id),
  'POST people/:id/name': async (me, req, _url, id) => renameOther(me, id, await readBody(req)),
  'POST people/:id/points': async (me, req, _url, id) => changePoints(me, id, await readBody(req)),
  'POST people/:id/role': async (me, req, _url, id) => changeRole(me, id, await readBody(req)),
  'POST people/:id/title': async (me, req, _url, id) => changeTitle(me, id, await readBody(req)),
  'POST people/:id/award': async (me, req, _url, id) => changeAward(me, id, await readBody(req)),
  'GET awards': (me, _req, url) => readAwards(me, url.searchParams.get('q') ?? ''),
  'POST people/:id/frame': async (me, req, _url, id) => changeFrame(me, id, await readBody(req)),
  'GET reports': (me) => readReports(me),
  'POST reports': async (me, req) => sendReport(me, await readBody(req)),
  'POST reports/:id/close': (me, _req, _url, id) => closeReport(me, id),
  'POST announcements': async (me, req) => announce(me, await readBody(req)),
  'POST announcements/:id/remove': (me, _req, _url, id) => removeNews(me, id),
  'POST media': async (me, req) => startUpload(me, await readBody(req)),
  'GET media/:id': (me, _req, _url, id) => serveMedia(me, id),
  'PUT media/:id/:part': (me, req, _url, id, part) => storeChunk(me, id, Number(part), req),
};

function find(method: string, path: string): { handler: Handler; id: string; part: string } | null {
  const segments = path.split('/');
  for (const [route, handler] of Object.entries(ROUTES)) {
    const [verb, pattern] = route.split(' ');
    const expected = pattern.split('/');
    if (verb !== method || expected.length !== segments.length) continue;
    const values: Record<string, string> = {};
    const matches = expected.every((piece, i) => {
      if (!piece.startsWith(':')) return piece === segments[i];
      values[piece.slice(1)] = segments[i];
      return true;
    });
    if (matches) return { handler, id: values.id ?? '', part: values.part ?? '' };
  }
  return null;
}

export default async (req: Request, context: Context) => {
  try {
    const url = new URL(req.url);
    const route = find(req.method, url.pathname.replace(/^\/api\/chat\//, ''));
    if (!route) throw new Refusal(404, 'not_found');
    const me = await identify(req, networkOf(context.ip));
    return await route.handler(me, req, url, route.id && uuid(route.id), route.part);
  } catch (error) {
    return failure(error);
  }
};

export const config: Config = { path: '/api/chat/*' };
