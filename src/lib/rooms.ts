import type { Room } from '../../shared/rooms';

let open: Room[] = [];

/** The rooms as the server last sent them. The engine keeps them current and redraws the screen when they change. */
export const rooms = () => open;
export const setRooms = (next: Room[]) => {
  open = next;
};
export const findRoom = (id: string | null | undefined): Room | undefined => open.find((room) => room.id === id);
