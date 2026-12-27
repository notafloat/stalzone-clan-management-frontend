import type { Squad } from "@/lib/squads/lineup";

/** Those in one room see each other on the 3D map. */
export const CLAN_ROOM = "clan";

export const squadRoom = (squadId: string) => `squad:${squadId}`;

/** Before the whole clan only those who have access to maps lead. A squad decides for itself. */
export const canLead = (room: string, hasAccess: boolean) =>
  hasAccess || room !== CLAN_ROOM;

export const isRoom = (room: string, squads: Pick<Squad, "id">[]) =>
  room === CLAN_ROOM || squads.some(({ id }) => squadRoom(id) === room);
