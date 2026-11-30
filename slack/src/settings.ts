// What the user sets in the panel. Pure, so the tests run it without a window
// or a host.
//
// The host keeps the settings in a file of its own (config.json in its data
// folder, readable only by the user since it holds two tokens), not in the
// panel's storage: it listens with the panel closed, and the panel's storage
// lives in the window, where the host can't read it.

export interface Settings {
  /** The user OAuth token (xoxp-…): reads as the user, so it sees their DMs
   *  and the channels they are in. "" = not set. */
  userToken: string;
  /** The app-level token (xapp-…, scope connections:write) that opens the
   *  Socket Mode connection. "" = not set. */
  appToken: string;
  /** @here, @channel and @everyone alert too. */
  alertBroadcasts: boolean;
  /** Replies in threads the user started or replied in alert too. */
  alertThreads: boolean;
  /** Toasts show the message's text, not only who sent it and where. */
  toastText: boolean;
  /** Conversation names that never alert: `general`, `alerts-*`. */
  mute: string[];
}

export const DEFAULTS: Settings = {
  userToken: "",
  appToken: "",
  alertBroadcasts: false,
  alertThreads: true,
  toastText: true,
  mute: [],
};

const MAX_PATTERNS = 100;
const MAX_PATTERN = 100;

function patterns(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split("\n") : [];
  const out: string[] = [];
  for (const p of list) {
    if (typeof p !== "string") continue;
    const t = p.trim().replace(/^#/, "").slice(0, MAX_PATTERN);
    if (t && !out.includes(t)) out.push(t);
    if (out.length === MAX_PATTERNS) break;
  }
  return out;
}

const token = (value: unknown, prefix: string) =>
  typeof value === "string" && value.trim().startsWith(prefix) ? value.trim() : "";

/** Any value as settings: unknown or broken fields fall back to the defaults,
 *  so a file written by another version never stops the listener. A token
 *  of the wrong kind (a bot token where the user token goes) is dropped. */
export function parseSettings(raw: unknown): Settings {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    userToken: token(o.userToken, "xoxp-"),
    appToken: token(o.appToken, "xapp-"),
    alertBroadcasts: o.alertBroadcasts === true,
    alertThreads: o.alertThreads !== false,
    toastText: o.toastText !== false,
    mute: patterns(o.mute),
  };
}

/** `*` matches anything, case ignored, a leading # optional. */
export function compileMute(list: string[]): (name: string) => boolean {
  const res = list.map((p) => {
    const body = p
      .split("*")
      .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*");
    return new RegExp(`^${body}$`, "i");
  });
  return (name) => res.some((re) => re.test(name.replace(/^#/, "")));
}
