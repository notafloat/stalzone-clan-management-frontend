import {
  bigint,
  bigserial,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import type { AuctionLot } from "../auction/auction";
import type { ArtefactEntry, GearKind, GearSource } from "../gear/gear";
import type { Totals } from "../gear/properties";
import type { AbsenceKind, StageMark } from "../kv/kv";
import type { MapPlan } from "../maps/maps";
import type { GuestDecision } from "../map3d/guests";
import type { SaveData, SaveKind } from "../map3d/saves";
import type { Permission } from "../members/access";
import type { Lineup } from "../squads/lineup";
import type { ClanInfo } from "../stalzone/types";

const timestampTz = (name: string) => timestamp(name, { withTimezone: true });

/** Keyed by UUID, because a player's name can change. */
export const players = pgTable(
  "players",
  {
    uuid: text("uuid").primaryKey(),
    name: text("name").notNull(),
    rank: text("rank").notNull(),
    joinedAt: timestampTz("joined_at").notNull(),
    lastLogin: timestampTz("last_login"),
    /** Null while the player is in the clan. */
    leftAt: timestampTz("left_at"),
    /** Set after a live check, so later page loads can find the player without the API. */
    characterId: text("character_id"),
    /** Only for those with access to notes. */
    note: text("note"),
    noteUpdatedBy: text("note_updated_by"),
    noteUpdatedAt: timestampTz("note_updated_at"),
    /** When the tracker asks for the player's operations next. Null: in its next run. */
    gearCheckAt: timestampTz("gear_check_at"),
    /** End of the newest operation already used, so an item a person removed doesn't come back from an old one. */
    gearSeenUntil: timestampTz("gear_seen_until"),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("players_name_idx").on(table.name),
    index("players_character_id_idx").on(table.characterId),
  ],
);

/** What the leader or a colonel opened to a player. They need no rows themselves. */
export const playerAccess = pgTable(
  "player_access",
  {
    playerUuid: text("player_uuid")
      .notNull()
      .references(() => players.uuid),
    permission: text("permission").$type<Permission>().notNull(),
    grantedBy: text("granted_by").notNull(),
    grantedAt: timestampTz("granted_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.playerUuid, table.permission] })],
);

/** Short texts next to a player's nickname. Everyone in the clan sees them, unlike notes. */
export const playerTags = pgTable("player_tags", {
  playerUuid: text("player_uuid")
    .primaryKey()
    .references(() => players.uuid),
  tags: jsonb("tags").$type<string[]>().notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});

/** The latest clan details, saved by the tracker so pages don't wait for the API. */
export const clanInfo = pgTable("clan_info", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<ClanInfo>().notNull(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});

export type EventType = "joined" | "left" | "promoted" | "demoted" | "renamed";

export const clanEvents = pgTable(
  "clan_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    playerUuid: text("player_uuid")
      .notNull()
      .references(() => players.uuid),
    /** The player's name when the event happened. */
    playerName: text("player_name").notNull(),
    type: text("type").$type<EventType>().notNull(),
    /** A rank, or a name for "renamed". */
    fromValue: text("from_value"),
    toValue: text("to_value"),
    /** Exact for "joined"; otherwise when the tracker noticed, up to one run late. */
    occurredAt: timestampTz("occurred_at").notNull(),
    /** Only for those with access to notes. */
    note: text("note"),
    noteUpdatedBy: text("note_updated_by"),
    noteUpdatedAt: timestampTz("note_updated_at"),
  },
  (table) => [
    index("clan_events_occurred_at_idx").on(table.occurredAt),
    unique("clan_events_once").on(
      table.playerUuid,
      table.type,
      table.occurredAt,
    ),
  ],
);

/** The clan's one current lineup. `version` stops people overwriting each other's saves. */
export const lineups = pgTable("lineups", {
  id: integer("id").primaryKey(),
  data: jsonb("data").$type<Lineup>().notNull(),
  version: integer("version").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/** Kept in the database so that the images are part of its backups. */
export const customMaps = pgTable("custom_maps", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  image: bytea("image").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestampTz("created_at").notNull().defaultNow(),
});

export const mapPlans = pgTable("map_plans", {
  id: text("id").primaryKey(),
  data: jsonb("data").$type<MapPlan>().notNull(),
  version: integer("version").notNull(),
  updatedBy: text("updated_by").notNull(),
  createdAt: timestampTz("created_at").notNull().defaultNow(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});

/** Plans on the 3D map, and recordings of what happened on it. */
export const map3dSaves = pgTable("map3d_saves", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<SaveKind>().notNull(),
  name: text("name").notNull(),
  data: jsonb("data").$type<SaveData>().notNull(),
  version: integer("version").notNull(),
  updatedBy: text("updated_by").notNull(),
  createdAt: timestampTz("created_at").notNull().defaultNow(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});

/** Whoever opens one can ask to be let onto the 3D map without an account. */
export const map3dLinks = pgTable("map3d_links", {
  id: text("id").primaryKey(),
  /** What the address has. Everyone in the clan may know the id, but not this. */
  token: text("token").notNull().unique(),
  name: text("name").notNull(),
  /** Nobody comes in by a closed one, whoever was let in by it included. */
  closedAt: timestampTz("closed_at"),
  /** The character of the one who made it, as names change. */
  ownerId: text("owner_id"),
  createdBy: text("created_by").notNull(),
  createdAt: timestampTz("created_at").notNull().defaultNow(),
});

export const map3dGuests = pgTable(
  "map3d_guests",
  {
    id: text("id").primaryKey(),
    linkId: text("link_id")
      .notNull()
      .references(() => map3dLinks.id, { onDelete: "cascade" }),
    /** Of the secret that only the guest's browser has. */
    secretHash: text("secret_hash").notNull(),
    name: text("name").notNull(),
    decision: text("decision")
      .$type<GuestDecision>()
      .notNull()
      .default("waiting"),
    /** Null for somebody admitted: for good. */
    expiresAt: timestampTz("expires_at"),
    decidedBy: text("decided_by"),
    requestedAt: timestampTz("requested_at").notNull().defaultNow(),
  },
  (table) => [index("map3d_guests_link_id_idx").on(table.linkId)],
);

/** Clan-wide settings, changed on the admin page. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestampTz("updated_at").notNull().defaultNow(),
});

export const kvWars = pgTable("kv_wars", {
  date: date("date", { mode: "string" }).primaryKey(),
  confirmed: boolean("confirmed").notNull().default(false),
  /** Fixed when the war is created, so later rule changes don't rewrite past attendance. */
  mandatory: boolean("mandatory").notNull().default(true),
  createdBy: text("created_by").notNull(),
  createdAt: timestampTz("created_at").notNull().defaultNow(),
});

export const kvMarks = pgTable(
  "kv_marks",
  {
    warDate: date("war_date", { mode: "string" })
      .notNull()
      .references(() => kvWars.date),
    playerUuid: text("player_uuid")
      .notNull()
      .references(() => players.uuid),
    plan: text("plan").notNull(),
    stages: jsonb("stages").$type<StageMark[]>().notNull(),
    absence: text("absence").$type<AbsenceKind>().notNull(),
    reason: text("reason").notNull(),
    why: text("why").notNull(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.warDate, table.playerUuid] })],
);

/** What the scoreboard showed for one player on one stage of a clan war. */
export const kvStats = pgTable(
  "kv_stats",
  {
    warDate: date("war_date", { mode: "string" })
      .notNull()
      .references(() => kvWars.date),
    playerUuid: text("player_uuid")
      .notNull()
      .references(() => players.uuid),
    stage: integer("stage").notNull(),
    kills: integer("kills").notNull(),
    deaths: integer("deaths").notNull(),
    assists: integer("assists").notNull(),
    treasury: integer("treasury").notNull(),
    score: integer("score").notNull(),
    updatedBy: text("updated_by").notNull(),
    updatedAt: timestampTz("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.warDate, table.playerUuid, table.stage] }),
  ],
);

/** The armour, weapons, containers, backpacks and artefacts of EXBO's item database, refreshed daily. */
export const gearItems = pgTable("gear_items", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<GearKind>().notNull(),
  category: text("category").notNull(),
  name: text("name").notNull(),
  rank: text("rank").notNull(),
  aliases: jsonb("aliases").$type<string[]>().notNull(),
  /** When the database last listed it. Items dropped from the game stay, as players may still have them. */
  updatedAt: timestampTz("updated_at").notNull(),
});

export const playerGear = pgTable(
  "player_gear",
  {
    playerUuid: text("player_uuid")
      .notNull()
      .references(() => players.uuid),
    /** No foreign key: operations name a few items that the item database doesn't have, or not yet. */
    itemId: text("item_id").notNull(),
    level: integer("level").notNull(),
    /** What is in a container or backpack. Empty if it isn't known. */
    artefacts: jsonb("artefacts")
      .$type<ArtefactEntry[]>()
      .notNull()
      .default([]),
    /** What the artefacts add up to. Empty if it isn't known. */
    totals: jsonb("totals").$type<Totals>().notNull().default({}),
    /** "game" only until a person confirms the item. Then `confirmedBy` is who did it last. */
    source: text("source").$type<GearSource>().notNull(),
    /** When the player last had it for certain, also if that was in an operation. */
    confirmedAt: timestampTz("confirmed_at").notNull(),
    confirmedBy: text("confirmed_by"),
  },
  (table) => [primaryKey({ columns: [table.playerUuid, table.itemId] })],
);

export const activityDays = pgTable(
  "activity_days",
  {
    playerUuid: text("player_uuid")
      .notNull()
      .references(() => players.uuid),
    /** The login's day in server time. */
    day: date("day", { mode: "string" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.playerUuid, table.day] })],
);

/** Items whose sales are stored: those opened lately and the busiest. How much of it is stored. */
export const auctionItems = pgTable("auction_items", {
  itemId: text("item_id").primaryKey(),
  /** When a member last opened it. Null for the busiest items, which are tracked anyway. */
  viewedAt: timestampTz("viewed_at"),
  /** When the newest sales were last asked for. */
  syncedAt: timestampTz("synced_at"),
  /** The newest sale stored. */
  newestAt: timestampTz("newest_at"),
  /** Every sale from this one to the newest is stored. Older ones may be too, but with a gap. */
  filledTo: timestampTz("filled_to"),
  /** Set once the history goes back far enough, or there is no older one. */
  isComplete: boolean("is_complete").notNull().default(false),
  /** The lots as last seen. */
  lots: jsonb("lots").$type<AuctionLot[]>().notNull().default([]),
  lotCount: integer("lot_count").notNull().default(0),
  lotsAt: timestampTz("lots_at"),
});

export const auctionSales = pgTable(
  "auction_sales",
  {
    itemId: text("item_id").notNull(),
    soldAt: timestampTz("sold_at").notNull(),
    /** For all of them, not for one. */
    price: bigint("price", { mode: "number" }).notNull(),
    amount: integer("amount").notNull(),
    /** An artefact's grade, 0 to 5. */
    quality: integer("quality"),
    level: integer("level"),
  },
  (table) => [
    // Pages overlap, so the same sale is often stored twice; this keeps one.
    unique()
      .on(
        table.itemId,
        table.soldAt,
        table.price,
        table.amount,
        table.quality,
        table.level,
      )
      .nullsNotDistinct(),
  ],
);

/** How busy each item's auction is, measured weekly, so that the busiest are tracked without being opened. */
export const auctionActivity = pgTable("auction_activity", {
  itemId: text("item_id").primaryKey(),
  measuredAt: timestampTz("measured_at").notNull(),
  salesPerDay: doublePrecision("sales_per_day").notNull(),
  /** Roubles a day: sales by their median price, so that a single absurd price doesn't count. */
  turnoverPerDay: doublePrecision("turnover_per_day").notNull(),
  /** The median price for one. Null if nothing sold, or if measured before this was kept. */
  unitPrice: doublePrecision("unit_price"),
});

/** Which items each member opened on the auction page, for their own "Вы недавно смотрели". */
export const auctionViews = pgTable(
  "auction_views",
  {
    /** The game's character, as the session has it. */
    characterId: text("character_id").notNull(),
    itemId: text("item_id").notNull(),
    viewedAt: timestampTz("viewed_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.itemId] })],
);

/** Each member's favourite auction items. Their history is kept like the busiest items'. */
export const auctionFavorites = pgTable(
  "auction_favorites",
  {
    characterId: text("character_id").notNull(),
    itemId: text("item_id").notNull(),
    addedAt: timestampTz("added_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.itemId] })],
);
