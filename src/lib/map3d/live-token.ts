import "server-only";
import { createHmac } from "node:crypto";
import { APP_URL, SESSION_SECRET } from "@/lib/env";

/** Only has to last until the browser connects. */
const TOKEN_LIFETIME_MS = 60 * 1000;
const LOCAL_ADDRESS = "ws://localhost:3001";

type Claims = {
  /** The character's id: one player can't open the map in many tabs. */
  player: string;
  name: string;
  room: string;
  /** May remove what others put up. */
  canClear: boolean;
  /** May show the others the map through their own camera. */
  canLead: boolean;
  /** When the connection ends, in milliseconds. After that the site is asked again. */
  endsAt?: number;
};

/** `scripts/live.mjs` has no other way to know who connects. It checks this in the same way. */
export function signLiveToken(claims: Claims) {
  if (!SESSION_SECRET) throw new Error("SESSION_SECRET is not set");
  const key = createHmac("sha256", SESSION_SECRET)
    .update("map3d-live")
    .digest();
  const body = Buffer.from(
    JSON.stringify({ ...claims, expiresAt: Date.now() + TOKEN_LIFETIME_MS }),
  ).toString("base64url");
  const signature = createHmac("sha256", key).update(body).digest("base64url");
  return `${body}.${signature}`;
}

/** On the server Caddy passes this path on. While developing, `npm run live` listens by itself. */
export const liveAddress = () =>
  process.env.NODE_ENV === "development"
    ? LOCAL_ADDRESS
    : `${APP_URL.replace(/^http/, "ws")}/live`;
