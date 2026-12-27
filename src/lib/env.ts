import "server-only";

export const APP_URL = process.env.APP_URL!;
export const EXBO_OAUTH_URL =
  process.env.EXBO_OAUTH_URL ?? "https://exbo.net/oauth";
export const EXBO_CLIENT_ID = process.env.EXBO_CLIENT_ID!;
export const EXBO_CLIENT_SECRET = process.env.EXBO_CLIENT_SECRET!;
export const STALZONE_API_URL =
  process.env.STALZONE_API_URL ?? "https://eapi.stalzone.com";
export const GEAR_DATA_URL =
  process.env.GEAR_DATA_URL ??
  "https://raw.githubusercontent.com/EXBO-Studio/stalzone-database/main/ru";
export const SESSION_SECRET = process.env.SESSION_SECRET;
export const DATABASE_URL = process.env.DATABASE_URL;
export const DATABASE_POOL_SIZE = Number(process.env.DATABASE_POOL_SIZE) || 10;
export const DEV_RANK = process.env.DEV_RANK;
export const CRON_SECRET = process.env.CRON_SECRET;
/** Where the files of the 3D map are, see "3D map" in README.md. */
export const MAP3D_DIR = process.env.MAP3D_DIR ?? "map3d";
