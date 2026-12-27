import type { ToBrowser, ToServer } from "@/lib/map3d/field";

export type LiveStatus = "off" | "connecting" | "on" | "lost";

const FIRST_RETRY_MS = 1000;
const MAX_RETRY_MS = 20_000;
const CONNECT_TIMEOUT_MS = 10_000;

/** The connection to the others on the map. It comes back on its own when it breaks. */
export class LiveConnection {
  private socket: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private delay = FIRST_RETRY_MS;
  private room: string | null = null;

  constructor(
    private readonly onMessage: (message: ToBrowser) => void,
    private readonly onStatus: (status: LiveStatus) => void,
  ) {}

  join(room: string) {
    this.leave();
    this.room = room;
    this.delay = FIRST_RETRY_MS;
    this.onStatus("connecting");
    void this.connect(room);
  }

  leave() {
    this.room = null;
    clearTimeout(this.retry);
    this.socket?.close();
    this.socket = null;
    this.onStatus("off");
  }

  send(message: ToServer) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  private async connect(room: string) {
    let address: { url: string; token: string };
    try {
      const res = await fetch(
        `/api/map3d/live?room=${encodeURIComponent(room)}`,
      );
      if (!res.ok) throw new Error(`The site answered ${res.status}`);
      address = await res.json();
    } catch {
      this.reconnect(room);
      return;
    }
    // Another room was chosen meanwhile, or none.
    if (this.room !== room) return;

    const socket = new WebSocket(
      `${address.url}?token=${encodeURIComponent(address.token)}`,
    );
    this.socket = socket;
    const timeout = setTimeout(() => socket.close(), CONNECT_TIMEOUT_MS);
    socket.addEventListener("open", () => {
      clearTimeout(timeout);
      if (this.socket !== socket) return;
      this.delay = FIRST_RETRY_MS;
      this.onStatus("on");
    });
    socket.addEventListener("message", ({ data }) => {
      if (this.socket === socket) this.onMessage(JSON.parse(data as string));
    });
    socket.addEventListener("close", () => {
      clearTimeout(timeout);
      if (this.socket !== socket) return;
      this.socket = null;
      this.reconnect(room);
    });
  }

  private reconnect(room: string) {
    if (this.room !== room) return;
    this.onStatus("lost");
    clearTimeout(this.retry);
    this.retry = setTimeout(() => void this.connect(room), this.delay);
    this.delay = Math.min(this.delay * 2, MAX_RETRY_MS);
  }
}
