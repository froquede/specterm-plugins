// The alert rules: which Slack events alert, and what makes an alert go
// away. Pure (state in, state out), so the tests run it without Slack.
//
// An alert is one message: a DM, a mention of the user or of one of their
// user groups, a reply in a thread they are in, and (if switched on) a
// broadcast. It goes away when the user answers in that conversation, reacts
// to the message, reads past it in Slack (the host polls the read marker), the
// message is deleted, or the user dismisses it here.

export type Kind = "dm" | "group-dm" | "mention" | "group" | "thread" | "broadcast";

export const KIND_LABEL: Record<Kind, string> = {
  dm: "DM",
  "group-dm": "group DM",
  mention: "mention",
  group: "group mention",
  thread: "thread reply",
  broadcast: "broadcast",
};

export interface Me {
  userId: string;
  teamId: string;
  /** The workspace's address with a trailing slash, from auth.test:
   *  https://example.slack.com/ */
  teamUrl: string;
  /** User groups the user is in (S…), for <!subteam^S…> mentions. */
  groups: string[];
}

export interface Alert {
  /** `channel:ts` */
  id: string;
  channel: string;
  ts: string;
  /** The thread it was posted in, or null at the top of the conversation. */
  threadTs: string | null;
  kind: Kind;
  user: string;
  userName: string;
  /** `#name`, the other person's name for a DM, "group DM". */
  channelName: string;
  /** The message as readable text (see readable()), cut short. */
  text: string;
  at: string;
}

export interface State {
  alerts: Alert[];
  /** `channel:threadTs` of the threads the user posted in, newest last. */
  threads: string[];
}

export const EMPTY: State = { alerts: [], threads: [] };

export const MAX_ALERTS = 200;
export const MAX_THREADS = 1000;
export const MAX_TEXT = 300;
/** Alerts older than this go away on their own. */
export const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

/** Slack's message event, the fields used here. */
export interface MessageEvent {
  type: "message";
  subtype?: string;
  channel: string;
  channel_type?: string;
  user?: string;
  bot_id?: string;
  text?: string;
  ts: string;
  thread_ts?: string;
  parent_user_id?: string;
  deleted_ts?: string;
}

/** Message subtypes that are someone saying something. Joins, topic changes,
 *  edits and the like never alert. */
const SPOKEN = new Set([undefined, "", "bot_message", "thread_broadcast", "file_share", "me_message"]);

/** Compares two Slack timestamps ("1764000000.123456") exactly; a float
 *  would round the microseconds. */
export function cmpTs(a: string, b: string): number {
  const [ai = "0", af = ""] = a.split(".");
  const [bi = "0", bf = ""] = b.split(".");
  if (ai.length !== bi.length) return ai.length - bi.length;
  if (ai !== bi) return ai < bi ? -1 : 1;
  const fa = af.padEnd(6, "0");
  const fb = bf.padEnd(6, "0");
  return fa === fb ? 0 : fa < fb ? -1 : 1;
}

const threadOf = (e: MessageEvent) => (e.thread_ts && e.thread_ts !== e.ts ? e.thread_ts : null);

/** The user ids a message mentions (<@U…>), for the host to look up. */
export function mentionedUsers(text: string): string[] {
  return [...new Set([...text.matchAll(/<@([UW][A-Z0-9]+)(?:\|[^>]*)?>/g)].map((m) => m[1]))];
}

/** Why a message from someone else alerts, or null. */
export function classify(e: MessageEvent, me: Me, threads: readonly string[], s: { alertBroadcasts: boolean; alertThreads: boolean }): Kind | null {
  const text = e.text ?? "";
  if (e.channel_type === "im") return "dm";
  if (e.channel_type === "mpim") return "group-dm";
  if (new RegExp(`<@${me.userId}(\\|[^>]*)?>`).test(text)) return "mention";
  if (me.groups.some((g) => text.includes(`<!subteam^${g}`))) return "group";
  const thread = threadOf(e);
  if (s.alertThreads && thread && (e.parent_user_id === me.userId || threads.includes(`${e.channel}:${thread}`))) return "thread";
  if (s.alertBroadcasts && /<!(here|channel|everyone)[|>]/.test(text)) return "broadcast";
  return null;
}

export interface Names {
  user: string;
  channel: string;
  /** Display names of the users the text mentions, by id. */
  users: Record<string, string>;
}

/** Slack's markup as plain text: <@U1> as @name, <#C1|general> as #general,
 *  <url|label> as the label, entities decoded, whitespace collapsed. */
export function readable(text: string, users: Record<string, string>): string {
  const out = text
    .replace(/<@([UW][A-Z0-9]+)(?:\|([^>]*))?>/g, (_, id, label) => `@${users[id] ?? label ?? id}`)
    .replace(/<#[CG][A-Z0-9]+\|([^>]*)>/g, "#$1")
    .replace(/<#([CG][A-Z0-9]+)>/g, "#$1")
    .replace(/<!subteam\^[A-Z0-9]+\|([^>]*)>/g, "$1")
    .replace(/<!subteam\^([A-Z0-9]+)>/g, "@$1")
    .replace(/<!(here|channel|everyone)(?:\|[^>]*)?>/g, "@$1")
    .replace(/<![^>|]*\|([^>]*)>/g, "$1")
    .replace(/<([^>|]+)\|([^>]+)>/g, "$2")
    .replace(/<([^>]+)>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
  return out.length > MAX_TEXT ? `${out.slice(0, MAX_TEXT - 1)}…` : out;
}

export interface Step {
  state: State;
  added: Alert | null;
  cleared: string[];
}

function without(state: State, drop: (a: Alert) => boolean): Step {
  const cleared = state.alerts.filter(drop).map((a) => a.id);
  return { state: cleared.length ? { ...state, alerts: state.alerts.filter((a) => !drop(a)) } : state, added: null, cleared };
}

function rememberThread(threads: string[], key: string): string[] {
  const rest = threads.filter((t) => t !== key);
  rest.push(key);
  return rest.length > MAX_THREADS ? rest.slice(rest.length - MAX_THREADS) : rest;
}

/** One message event. `names` resolves who and where (the host looks them
 *  up before calling); `muted` is the mute list compiled. */
export function onMessage(
  state: State,
  e: MessageEvent,
  me: Me,
  s: { alertBroadcasts: boolean; alertThreads: boolean },
  names: Names,
  muted: (name: string) => boolean,
  now: string
): Step {
  if (e.subtype === "message_deleted" && e.deleted_ts) {
    const id = `${e.channel}:${e.deleted_ts}`;
    return without(state, (a) => a.id === id);
  }
  if (!SPOKEN.has(e.subtype)) return { state, added: null, cleared: [] };
  const thread = threadOf(e);

  // The user said something: whatever came before it there is answered.
  if (e.user === me.userId) {
    const threads = thread ? rememberThread(state.threads, `${e.channel}:${thread}`) : state.threads;
    const r = without(
      state,
      (a) =>
        a.channel === e.channel &&
        cmpTs(a.ts, e.ts) < 0 &&
        (thread ? a.threadTs === thread || a.ts === thread : a.threadTs === null)
    );
    return { ...r, state: { ...r.state, threads } };
  }

  const kind = classify(e, me, state.threads, s);
  if (!kind) return { state, added: null, cleared: [] };
  // A DM can't be muted by mistake with a channel pattern: patterns name
  // channels, and a DM's name is a person's.
  if (kind !== "dm" && muted(names.channel)) return { state, added: null, cleared: [] };
  const id = `${e.channel}:${e.ts}`;
  if (state.alerts.some((a) => a.id === id)) return { state, added: null, cleared: [] };

  const alert: Alert = {
    id,
    channel: e.channel,
    ts: e.ts,
    threadTs: thread,
    kind,
    user: e.user ?? e.bot_id ?? "",
    userName: names.user,
    channelName: names.channel,
    text: readable(e.text ?? "", names.users),
    at: now,
  };
  const alerts = [...state.alerts, alert];
  return {
    state: { ...state, alerts: alerts.length > MAX_ALERTS ? alerts.slice(alerts.length - MAX_ALERTS) : alerts },
    added: alert,
    cleared: [],
  };
}

/** The user reacted to a message: its alert is seen. */
export function onReaction(state: State, e: { user?: string; item?: { type?: string; channel?: string; ts?: string } }, me: Me): Step {
  if (e.user !== me.userId || e.item?.type !== "message") return { state, added: null, cleared: [] };
  const id = `${e.item.channel}:${e.item.ts}`;
  return without(state, (a) => a.id === id);
}

/** The user's read marker in a conversation (conversations.info last_read):
 *  what they read past at the top of it is seen. Threads have their own
 *  marker, which Slack's API doesn't expose, so they stay. */
export function onRead(state: State, channel: string, lastRead: string): Step {
  if (!lastRead || lastRead === "0000000000.000000") return { state, added: null, cleared: [] };
  return without(state, (a) => a.channel === channel && a.threadTs === null && cmpTs(a.ts, lastRead) <= 0);
}

export function dismiss(state: State, ids: readonly string[] | "all"): Step {
  return without(state, (a) => ids === "all" || ids.includes(a.id));
}

export function prune(state: State, now: string): Step {
  const cutoff = Date.parse(now) - MAX_AGE_MS;
  return without(state, (a) => Date.parse(a.at) < cutoff);
}

/** The conversations with an alert at the top (not in a thread): the ones
 *  whose read marker is worth polling. */
export function channelsToPoll(state: State): string[] {
  return [...new Set(state.alerts.filter((a) => a.threadTs === null).map((a) => a.channel))];
}

/** Where the panel groups an alert: the thread, or the conversation. */
export const groupKey = (a: Alert) => (a.threadTs ? `${a.channel}:${a.threadTs}` : a.channel);

/** The message's link: Slack's permalink format, which opens the desktop
 *  app from the browser. */
export function permalink(teamUrl: string, a: Pick<Alert, "channel" | "ts" | "threadTs">): string {
  const base = `${teamUrl.replace(/\/*$/, "/")}archives/${a.channel}/p${a.ts.replace(".", "")}`;
  return a.threadTs ? `${base}?thread_ts=${a.threadTs}&cid=${a.channel}` : base;
}

/** The toast for alerts that just came in together. */
export function toastFor(added: Alert[], showText: boolean) {
  if (added.length === 0) return null;
  const a = added[added.length - 1];
  const where = a.kind === "dm" ? "" : ` in ${a.channelName}`;
  return {
    title: `${a.userName}${where}`,
    tag: KIND_LABEL[a.kind],
    body: showText && a.text ? a.text : undefined,
    more: added.length > 1 ? added.length - 1 : undefined,
    payload: { group: groupKey(a) },
  };
}

/** Any value as state, for a file written by another version. */
export function parseState(raw: unknown): State {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const alerts = Array.isArray(o.alerts)
    ? o.alerts
        .filter((a): a is Record<string, unknown> => !!a && typeof a === "object" && typeof (a as any).channel === "string" && typeof (a as any).ts === "string")
        .map(
          (a): Alert => ({
            id: `${a.channel}:${a.ts}`,
            channel: str(a.channel),
            ts: str(a.ts),
            threadTs: typeof a.threadTs === "string" ? a.threadTs : null,
            kind: (a.kind as Kind) in KIND_LABEL ? (a.kind as Kind) : "mention",
            user: str(a.user),
            userName: str(a.userName) || "someone",
            channelName: str(a.channelName),
            text: str(a.text).slice(0, MAX_TEXT),
            at: str(a.at) || new Date(0).toISOString(),
          })
        )
        .slice(-MAX_ALERTS)
    : [];
  const threads = Array.isArray(o.threads) ? o.threads.filter((t): t is string => typeof t === "string").slice(-MAX_THREADS) : [];
  return { alerts, threads };
}
