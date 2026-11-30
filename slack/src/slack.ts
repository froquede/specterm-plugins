// Talking to Slack: the Web API methods the plugin calls, and the Socket Mode
// connection events arrive on. Socket Mode is a websocket the app opens to
// Slack, so nothing needs a public address.
//
// SPECTERM_SLACK_API_URL points both at a fake Slack in the tests.

import WebSocket from "ws";

export const apiBase = () => (process.env.SPECTERM_SLACK_API_URL ?? "https://slack.com/api").replace(/\/+$/, "");

export class SlackError extends Error {
  readonly code: string;
  readonly retryAfter?: number;
  constructor(code: string, retryAfter?: number) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const TIMEOUT_MS = 15_000;

/** One Web API call, form-encoded, the token as a bearer header. */
export async function call(method: string, token: string, params: Record<string, string | number | boolean> = {}): Promise<any> {
  const body = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  const res = await fetch(`${apiBase()}/${method}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 429) throw new SlackError("ratelimited", Number(res.headers.get("retry-after")) || 60);
  if (!res.ok) throw new SlackError(`HTTP ${res.status}`);
  const json: any = await res.json();
  if (!json?.ok) throw new SlackError(String(json?.error ?? "unknown_error"));
  return json;
}

/** Slack's error codes as something to do about them. */
export function explain(err: unknown): string {
  const code = err instanceof SlackError ? err.code : err instanceof Error ? err.message : String(err);
  switch (code) {
    case "invalid_auth":
    case "not_authed":
    case "token_revoked":
    case "account_inactive":
      return `Slack refused a token (${code}): paste it again.`;
    case "missing_scope":
      return "A token is missing a scope: compare the app with the manifest in the README.";
    case "ratelimited":
      return "Slack is rate limiting the app; it will retry.";
    default:
      return `Slack: ${code}`;
  }
}

export type SocketStatus = { state: "connecting" } | { state: "connected" } | { state: "error"; message: string };

const PING_MS = 30_000;
const PONG_WAIT_MS = 10_000;
const BACKOFF_MS = [1_000, 2_000, 5_000, 15_000, 30_000, 60_000];

/** A Socket Mode connection that stays up: each envelope is acknowledged
 *  before its event is handed on (Slack resends what isn't acknowledged in
 *  3 s), a refresh Slack announces opens a new socket, and a socket that
 *  stops answering pings is dropped and reopened. close() ends it for good. */
export class SocketClient {
  private ws: WebSocket | null = null;
  private closed = false;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private ping: ReturnType<typeof setInterval> | null = null;
  private pongDue: ReturnType<typeof setTimeout> | null = null;

  private readonly appToken: string;
  private readonly onEvent: (event: any) => void;
  private readonly onStatus: (status: SocketStatus) => void;

  constructor(appToken: string, onEvent: (event: any) => void, onStatus: (status: SocketStatus) => void) {
    this.appToken = appToken;
    this.onEvent = onEvent;
    this.onStatus = onStatus;
  }

  start() {
    void this.open();
  }

  private async open() {
    if (this.closed) return;
    this.onStatus({ state: "connecting" });
    let url: string;
    try {
      url = (await call("apps.connections.open", this.appToken)).url;
    } catch (err) {
      // A refused token won't get better by retrying fast.
      const fatal = err instanceof SlackError && /auth|revoked|inactive|scope/.test(err.code);
      this.onStatus({ state: "error", message: explain(err) });
      return this.later(fatal ? 300_000 : err instanceof SlackError && err.retryAfter ? err.retryAfter * 1000 : undefined);
    }
    if (this.closed) return;
    const ws = new WebSocket(url);
    this.ws = ws;
    ws.on("message", (data) => this.receive(ws, String(data)));
    ws.on("pong", () => this.clearPongDue());
    ws.on("error", () => {
      // "close" follows and reconnects.
    });
    ws.on("close", () => {
      if (this.ws !== ws) return;
      this.stopPing();
      this.ws = null;
      if (this.closed) return;
      this.onStatus({ state: "error", message: "Slack connection lost; reconnecting." });
      this.later();
    });
  }

  private receive(ws: WebSocket, raw: string) {
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.envelope_id) ws.send(JSON.stringify({ envelope_id: msg.envelope_id }));
    if (msg.type === "hello") {
      this.failures = 0;
      this.startPing(ws);
      this.onStatus({ state: "connected" });
    } else if (msg.type === "disconnect") {
      // Slack is about to drop this socket: move to a new one now.
      if (this.ws === ws) {
        this.stopPing();
        this.ws = null;
        ws.removeAllListeners("close");
        ws.close();
        void this.open();
      }
    } else if (msg.type === "events_api" && msg.payload?.event) {
      this.onEvent(msg.payload.event);
    }
  }

  private startPing(ws: WebSocket) {
    this.stopPing();
    this.ping = setInterval(() => {
      if (this.pongDue) return;
      ws.ping();
      this.pongDue = setTimeout(() => ws.terminate(), PONG_WAIT_MS);
    }, PING_MS);
  }

  private clearPongDue() {
    if (this.pongDue) clearTimeout(this.pongDue);
    this.pongDue = null;
  }

  private stopPing() {
    if (this.ping) clearInterval(this.ping);
    this.ping = null;
    this.clearPongDue();
  }

  private later(ms?: number) {
    if (this.closed || this.retry) return;
    const wait = ms ?? BACKOFF_MS[Math.min(this.failures, BACKOFF_MS.length - 1)];
    this.failures++;
    this.retry = setTimeout(() => {
      this.retry = null;
      void this.open();
    }, wait);
  }

  close() {
    this.closed = true;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    this.stopPing();
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.removeAllListeners("close");
      ws.on("error", () => {});
      ws.terminate();
    }
  }
}
