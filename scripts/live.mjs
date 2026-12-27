// Keeps those who are on the 3D map together in touch: where everyone is, what they put up and
// what they throw. Everything is in memory, so a restart clears the rooms.
// On the server it is a service of its own, see compose.prod.yaml. While developing: npm run live
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import {
  grenadeOf,
  parseMessage,
  whyNotPlaced,
} from "../src/lib/map3d/field.ts";

const PORT = Number(process.env.LIVE_PORT) || 3001;
const MAX_CONNECTIONS = 80;
const MAX_CONNECTIONS_PER_PLAYER = 3;
const MAX_MESSAGE_BYTES = 2048;
/** A saved plan with all its structures comes in one message, but not one after another. */
const MAX_LAYOUT_BYTES = 256 * 1024;
const LAYOUT_EVERY_MS = 2000;
/** In a room at once. */
const MAX_THROWN = 200;
const MAX_MESSAGES_PER_SECOND = 40;
const POSES_EVERY_MS = 100;
const HEARTBEAT_MS = 30_000;
/** The site checks who the player is only when they connect, so nobody stays connected for good. */
const MAX_CONNECTION_MS = 2 * 60 * 60 * 1000;
/** What was put up in an empty room waits this long for the players to come back. */
const KEEP_EMPTY_ROOM_MS = 12 * 60 * 60 * 1000;

const { SESSION_SECRET, APP_URL } = process.env;
if (!SESSION_SECRET || !APP_URL) {
  console.error("SESSION_SECRET and APP_URL must be set");
  process.exit(1);
}
const origin = new URL(APP_URL).origin;
/** The same as in src/lib/map3d/live-token.ts. */
const key = createHmac("sha256", SESSION_SECRET).update("map3d-live").digest();

/** Who the site says it is, or null if the site didn't say so just now. */
function readToken(token) {
  const [body, signature] = (token ?? "").split(".");
  if (!body || !signature) return null;
  const expected = createHmac("sha256", key).update(body).digest();
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return null;
  }
  const claims = JSON.parse(Buffer.from(body, "base64url").toString());
  return claims.expiresAt > Date.now() ? claims : null;
}

/** By name: { people, placed, thrown, lead, view, moved, emptySince } */
const rooms = new Map();
let nextId = 1;

function roomOf(name) {
  let room = rooms.get(name);
  if (!room) {
    room = {
      people: new Map(),
      placed: [],
      thrown: [],
      /** The id of the one whose camera the others follow, and where it is. */
      lead: null,
      view: null,
      isViewNew: false,
      moved: new Set(),
      emptySince: null,
    };
    rooms.set(name, room);
  }
  room.emptySince = null;
  return room;
}

const describe = ({ id, name, number, pose }) => ({ id, name, number, pose });

function send(person, message) {
  if (person.socket.readyState === 1) {
    person.socket.send(JSON.stringify(message));
  }
}

function tellRoom(room, message, except) {
  const text = JSON.stringify(message);
  for (const { socket } of room.people.values()) {
    if (socket !== except && socket.readyState === 1) socket.send(text);
  }
}

/** Forgets the grenades that have burnt out. */
function thrownNow(room) {
  const now = Date.now();
  room.thrown = room.thrown.filter(
    ({ thrown, at }) =>
      now - at < (thrown.flight + grenadeOf(thrown.kind).seconds) * 1000,
  );
  return room.thrown.map(({ thrown, at }) => ({
    ...thrown,
    age: (now - at) / 1000,
  }));
}

function setLead(room, id) {
  if (room.lead === id) return;
  room.lead = id;
  room.view = null;
  room.isViewNew = false;
  tellRoom(room, { t: "lead", id });
}

/** Why they can't change or remove it, or null if they can. */
const whyNotTheirs = ({ by }, person) =>
  by === person.name || person.canClear
    ? null
    : `Это поставил ${by}: менять и убирать может он сам или те, у кого есть доступ к картам`;

const handlers = {
  pose(room, person, { pose }) {
    person.pose = pose;
    room.moved.add(person.id);
  },
  put(room, person, { placed }) {
    // Something that already stands is moved, turned or changed this way.
    const before = room.placed.find(({ id }) => id === placed.id);
    const others = room.placed.filter((other) => other !== before);
    const refusal =
      (before && whyNotTheirs(before, person)) ??
      whyNotPlaced(others, placed.kind);
    if (refusal) {
      send(person, { t: "refused", text: refusal, id: placed.id });
      return;
    }
    const mine = { ...placed, by: before?.by ?? person.name };
    room.placed = [...others, mine];
    tellRoom(room, { t: "put", placed: mine });
  },
  remove(room, person, { id }) {
    const thing =
      room.placed.find((other) => other.id === id) ??
      room.thrown.find(({ thrown }) => thrown.id === id)?.thrown;
    if (!thing) return;
    const refusal = whyNotTheirs(thing, person);
    if (refusal) {
      send(person, { t: "refused", text: refusal });
      return;
    }
    room.placed = room.placed.filter((other) => other !== thing);
    room.thrown = room.thrown.filter(({ thrown }) => thrown !== thing);
    tellRoom(room, { t: "remove", ids: [id] });
  },
  clear(room, person) {
    const isRemoved = ({ by }) => person.canClear || by === person.name;
    const ids = room.placed.filter(isRemoved).map(({ id }) => id);
    room.placed = room.placed.filter((placed) => !isRemoved(placed));
    if (ids.length > 0) tellRoom(room, { t: "remove", ids });
  },
  throw(room, person, { thrown }) {
    thrownNow(room);
    if (room.thrown.length >= MAX_THROWN) return;
    const mine = { ...thrown, by: person.name };
    room.thrown.push({ thrown: mine, at: Date.now() });
    tellRoom(room, { t: "throw", thrown: mine }, person.socket);
  },
  ping(room, person, { at }) {
    tellRoom(room, { t: "ping", at, by: person.name });
  },
  shot(room, person, shot) {
    tellRoom(room, shot, person.socket);
  },
  load(room, person, { layout }) {
    if (!person.canClear) {
      send(person, {
        t: "refused",
        text: "Открывать планы для всех могут те, у кого есть доступ к картам",
      });
      return;
    }
    if (Date.now() - person.loadedAt < LAYOUT_EVERY_MS) return;
    person.loadedAt = Date.now();
    room.placed = layout.placed.map((placed) => ({
      ...placed,
      by: person.name,
    }));
    tellRoom(room, {
      t: "loaded",
      layout: { ...layout, placed: room.placed },
      by: person.name,
    });
  },
  lead(room, person, { isOn }) {
    if (!isOn) {
      if (room.lead === person.id) setLead(room, null);
      return;
    }
    const other = room.people.get(room.lead);
    // Those with access to maps may take over, or a forgotten tab would lead for hours.
    const refusal = !person.canLead
      ? "Вести весь клан могут те, у кого есть доступ к картам"
      : other && other !== person && !person.canClear
        ? `Сейчас ведёт ${other.name}`
        : null;
    if (refusal) send(person, { t: "refused", text: refusal });
    else setLead(room, person.id);
  },
  view(room, person, { view }) {
    if (room.lead !== person.id) return;
    room.view = view;
    room.isViewNew = true;
  },
};

function join(socket, claims) {
  const room = roomOf(claims.room);
  const taken = new Set([...room.people.values()].map(({ number }) => number));
  let number = 0;
  while (taken.has(number)) number++;
  const person = {
    id: `p${nextId++}`,
    player: claims.player,
    name: claims.name,
    canClear: claims.canClear,
    canLead: claims.canLead,
    loadedAt: 0,
    number,
    pose: null,
    socket,
  };
  room.people.set(person.id, person);
  send(person, {
    t: "welcome",
    you: person.id,
    people: [...room.people.values()].map(describe),
    placed: room.placed,
    thrown: thrownNow(room),
    lead: room.lead,
    view: room.view,
  });
  tellRoom(room, { t: "join", person: describe(person) }, socket);

  let second = 0;
  let messages = 0;
  socket.on("message", (data, isBinary) => {
    const now = Math.floor(Date.now() / 1000);
    if (now !== second) {
      second = now;
      messages = 0;
    }
    if (++messages > MAX_MESSAGES_PER_SECOND) {
      socket.close(1008, "Too many messages");
      return;
    }
    const message = isBinary ? null : parseMessage(data.toString());
    const isTooLong = message?.t !== "load" && data.length > MAX_MESSAGE_BYTES;
    if (message && !isTooLong) handlers[message.t](room, person, message);
  });
  socket.on("close", () => {
    room.people.delete(person.id);
    room.moved.delete(person.id);
    if (room.lead === person.id) setLead(room, null);
    tellRoom(room, { t: "leave", id: person.id });
    if (room.people.size === 0) room.emptySince = Date.now();
  });

  socket.isAlive = true;
  socket.on("pong", () => (socket.isAlive = true));
  socket.endsAt = Math.min(
    Date.now() + MAX_CONNECTION_MS,
    claims.endsAt ?? Infinity,
  );
}

const http = createServer((_req, res) => {
  // For the check that it runs. It doesn't say who is where.
  res.writeHead(200, { "Content-Type": "text/plain" }).end("ok");
});
const server = new WebSocketServer({
  noServer: true,
  maxPayload: MAX_LAYOUT_BYTES,
});

http.on("upgrade", (req, socket, head) => {
  const refuse = (status) => {
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
  };
  socket.on("error", () => socket.destroy());
  let claims = null;
  try {
    const url = new URL(req.url, "http://live");
    claims = readToken(url.searchParams.get("token"));
  } catch {}
  if (!claims || req.headers.origin !== origin) return refuse("403 Forbidden");
  const people = [...rooms.values()].flatMap((room) => [
    ...room.people.values(),
  ]);
  const own = people.filter(({ player }) => player === claims.player);
  if (
    people.length >= MAX_CONNECTIONS ||
    own.length >= MAX_CONNECTIONS_PER_PLAYER
  ) {
    return refuse("503 Service Unavailable");
  }
  server.handleUpgrade(req, socket, head, (ws) => {
    ws.on("error", () => ws.terminate());
    join(ws, claims);
  });
});

setInterval(() => {
  for (const room of rooms.values()) {
    if (room.isViewNew) {
      room.isViewNew = false;
      const { socket } = room.people.get(room.lead);
      tellRoom(room, { t: "view", view: room.view }, socket);
    }
    if (room.moved.size === 0) continue;
    const poses = {};
    for (const id of room.moved) poses[id] = room.people.get(id).pose;
    room.moved.clear();
    tellRoom(room, { t: "poses", poses });
  }
}, POSES_EVERY_MS);

setInterval(() => {
  const now = Date.now();
  for (const socket of server.clients) {
    if (!socket.isAlive) socket.terminate();
    else if (now > socket.endsAt) socket.close(4000, "Connect again");
    else {
      socket.isAlive = false;
      socket.ping();
    }
  }
  for (const [name, room] of rooms) {
    if (room.emptySince && now - room.emptySince > KEEP_EMPTY_ROOM_MS) {
      rooms.delete(name);
    }
  }
}, HEARTBEAT_MS);

http.listen(PORT, () => console.log(`Live map on port ${PORT}`));

// Docker stops a container with this. Browsers connect again on their own.
process.on("SIGTERM", () => process.exit(0));
