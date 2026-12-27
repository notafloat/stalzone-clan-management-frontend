import type { Squad } from "@/lib/squads/lineup";

/** Those in one room see each other on the 3D map. */
export const CLAN_ROOM = "clan";

export const squadRoom = (squadId: string) => `squad:${squadId}`;

/** Apart from the clan's own rooms: guests don't see what is planned there. */
export const guestRoom = (linkId: string) => `guests:${linkId}`;

/** Before the whole clan only those who have access to maps lead. A squad decides for itself. */
export const canLead = (room: string, hasAccess: boolean) =>
  hasAccess || room !== CLAN_ROOM;

export const isRoom = (
  room: string,
  squads: Pick<Squad, "id">[],
  links: { id: string }[],
) =>
  room === CLAN_ROOM ||
  squads.some(({ id }) => squadRoom(id) === room) ||
  links.some(({ id }) => guestRoom(id) === room);
