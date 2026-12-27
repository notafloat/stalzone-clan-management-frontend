"use server";

import { getDb } from "@/lib/db/client";
import { getGuest, rememberGuest } from "@/lib/map3d/access";
import { parseGuestName } from "@/lib/map3d/guests";
import { addGuest, askAgain, findOpenLink } from "@/lib/map3d/guests-store";

/** Open to everyone who has the link: it only puts them in the list of those who wait. */
export async function askForMap(
  token: unknown,
  value: unknown,
): Promise<"asked" | "bad-name" | "no-link" | "too-many"> {
  const db = getDb();
  const link =
    db && typeof token === "string" ? await findOpenLink(db, token) : null;
  if (!db || !link) return "no-link";
  const name = parseGuestName(value);
  if (!name) return "bad-name";

  const guest = await getGuest();
  if (guest?.linkId === link.id) {
    // Whoever was refused can't ask again and again.
    if (guest.state === "expired") await askAgain(db, guest.id, name);
    return "asked";
  }
  const key = await addGuest(db, link.id, name);
  if (!key) return "too-many";
  await rememberGuest(key);
  return "asked";
}
