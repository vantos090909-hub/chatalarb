import { can } from '../../shared/permissions';
import { canPost, isPrivileged } from '../../shared/rules';
import type { Me, MessageKind } from '../../shared/types';
import { ApiError, errorText } from './api';
import { display } from './display';

type FileKind = Exclude<MessageKind, 'text'>;
type Place = 'room' | 'private';
const KINDS: FileKind[] = ['image', 'video', 'audio'];

/** The files this person may send, and the ones with a button: a switched-off feature has none. */
export function sendable(me: Me, place: Place): { shown: FileKind[]; allowed: FileKind[] } {
  const allowed = KINDS.filter((kind) => canPost(me, place, kind));
  const on = display().features[place === 'room' ? 'roomMedia' : 'privateMedia'];
  return { shown: on ? KINDS : allowed, allowed };
}

/** Why a file button is locked, in the words the server would use. */
export function lockedText(me: Me, place: Place): string {
  const { guestMessage, mediaLevel } = display();
  if (me.role === 'guest') return guestMessage;
  const low = place === 'room' && !isPrivileged(me) && me.points < mediaLevel;
  return errorText(low ? new ApiError('room_media_level', null, { level: mediaLevel }) : new ApiError('media_off'));
}

/** Why this person cannot write in a room. */
export function silentText(me: Me, locked: boolean): string {
  if (can(me, 'writeRoom') && locked) return errorText(new ApiError('room_locked'));
  return me.role === 'guest' ? display().guestMessage : errorText(new ApiError('write_off'));
}
