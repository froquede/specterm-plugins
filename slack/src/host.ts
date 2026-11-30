// The Slack plugin's host side, run in Specterm's plugin host process from
// launch ("activation": "startup"), so it listens with the panel closed. It
// owns the settings (config.json, readable only by the user since it holds
// two tokens) and the alerts (state.json, so a restart keeps what is still
// unseen). Alerts are the tab-bar badge, their number, and a toast for what
// comes in, messages arriving together sharing one.
//
// Events only arrive while Specterm runs: what was said while it was closed
// is not caught up on.

import fs from "node:fs";
import path from "node:path";
import type { PluginHostContext } from "../../shared/specterm-plugin-api.ts";
import {
  type Alert,
  type Me,
  type MessageEvent,
  type State,
  type Step,
  channelsToPoll,
  classify,
  dismiss,
  mentionedUsers,
  onMessage,
  onReaction,
  onRead,
  parseState,
  prune,
  toastFor,
} from "./engine.ts";
import { type Settings, compileMute, parseSettings } from "./settings.ts";
import { SocketClient, type SocketStatus, call, explain } from "./slack.ts";

/** The settings as the panel sees them: the tokens never leave. */
export type PublicSettings = Omit<Settings, "userToken" | "appToken"> & { hasUserToken: boolean; hasAppToken: boolean };

export interface Snapshot {
  configured: boolean;
  status: SocketStatus | { state: "off" };
  /** Who the user token belongs to, once known. */
  me: { name: string; teamUrl: string } | null;
  alerts: Alert[];
}

// The env var is for the tests.
const READ_POLL_MS = Number(process.env.SPECTERM_SLACK_READ_POLL_MS) || 60_000;
const GROUPS_REFRESH_MS = 6 * 3600 * 1000;
const PRUNE_MS = 3600 * 1000;
/** Messages that arrive within this of each other share a toast. */
const TOAST_WAIT_MS = 1_500;
const MAX_NAMES = 2000;

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8"));
  } catch {
    return undefined;
  }
}

function writeJson(file: string, value: unknown, mode = 0o644) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value), { mode });
  fs.renameSync(tmp, file);
}

export function activate(ctx: PluginHostContext) {
  fs.mkdirSync(ctx.storagePath, { recursive: true });
  const configFile = path.join(ctx.storagePath, "config.json");
  const stateFile = path.join(ctx.storagePath, "state.json");

  let settings = parseSettings(readJson(configFile));
  let muted = compileMute(settings.mute);
  let state: State = parseState(readJson(stateFile));
  let me: (Me & { name: string }) | null = null;
  let status: Snapshot["status"] = { state: "off" };
  let socket: SocketClient | null = null;
  /** Bumped on every reconfigure: work started for older settings drops its result. */
  let generation = 0;
  let pending: Alert[] = [];
  let toastTimer: unknown = null;
  let readTimer: unknown = null;
  let groupsTimer: unknown = null;

  // Names by user or channel id, kept for the session.
  const userNames = new Map<string, string>();
  const channelNames = new Map<string, string>();
  const remember = (map: Map<string, string>, id: string, name: string) => {
    if (map.size >= MAX_NAMES) map.delete(map.keys().next().value!);
    map.set(id, name);
  };

  const configured = () => settings.userToken !== "" && settings.appToken !== "";
  const publicSettings = (): PublicSettings => {
    const { userToken, appToken, ...rest } = settings;
    return { ...rest, hasUserToken: userToken !== "", hasAppToken: appToken !== "" };
  };
  const snapshot = (): Snapshot => ({
    configured: configured(),
    status,
    me: me ? { name: me.name, teamUrl: me.teamUrl } : null,
    alerts: state.alerts,
  });

  const publish = () => {
    ctx.setBadge(state.alerts.length || null);
    ctx.emit("changed", snapshot());
  };

  const save = () => {
    try {
      writeJson(stateFile, state);
    } catch {
      // A full disk only costs alerts that come back, or don't, after a restart.
    }
  };

  const apply = (r: Step) => {
    if (r.state === state) return false;
    state = r.state;
    save();
    return true;
  };

  async function userName(id: string | undefined, fallback?: string): Promise<string> {
    if (!id) return fallback || "someone";
    const known = userNames.get(id);
    if (known) return known;
    try {
      const u = id.startsWith("B")
        ? (await call("bots.info", settings.userToken, { bot: id })).bot
        : (await call("users.info", settings.userToken, { user: id })).user;
      const name = u?.profile?.display_name || u?.real_name || u?.name || fallback || id;
      remember(userNames, id, name);
      return name;
    } catch {
      return fallback || id;
    }
  }

  async function channelName(id: string, type: string | undefined): Promise<string> {
    if (type === "mpim") return "group DM";
    const known = channelNames.get(id);
    if (known) return known;
    try {
      const c = (await call("conversations.info", settings.userToken, { channel: id })).channel;
      const name = c?.is_im ? await userName(c.user) : c?.is_mpim ? "group DM" : `#${c?.name ?? id}`;
      remember(channelNames, id, name);
      return name;
    } catch {
      return type === "im" ? "DM" : id;
    }
  }

  const flushToast = () => {
    toastTimer = null;
    const toast = toastFor(pending.filter((a) => state.alerts.some((s) => s.id === a.id)), settings.toastText);
    pending = [];
    if (toast) ctx.toast(toast);
  };

  async function handleMessage(e: MessageEvent & { username?: string; bot_profile?: { name?: string } }) {
    if (!me) return;
    const gen = generation;
    const self = me;
    // Look up names only for what alerts (classify is the rules' own test);
    // onMessage below decides for real, with the names in hand.
    const fromOther = e.user !== self.userId && !e.subtype?.startsWith("message_") && classify(e, self, state.threads, settings) !== null;
    const names = { user: "", channel: "", users: {} as Record<string, string> };
    if (fromOther) {
      const ids = mentionedUsers(e.text ?? "").slice(0, 10);
      const [user, channel, ...mentioned] = await Promise.all([
        userName(e.user ?? e.bot_id, e.bot_profile?.name ?? e.username),
        channelName(e.channel, e.channel_type),
        ...ids.map((id) => userName(id)),
      ]);
      Object.assign(names, { user, channel });
      ids.forEach((id, i) => (names.users[id] = mentioned[i]));
    }
    if (gen !== generation || !me) return;
    const r = onMessage(state, e, self, settings, names, muted, new Date().toISOString());
    if (!apply(r)) return;
    if (r.added) {
      pending.push(r.added);
      if (toastTimer === null) toastTimer = ctx.setTimeout(flushToast, TOAST_WAIT_MS);
    }
    publish();
  }

  function handleEvent(event: any) {
    if (!me || !event) return;
    if (event.type === "message") void handleMessage(event).catch(() => {});
    else if (event.type === "reaction_added" && apply(onReaction(state, event, me))) publish();
  }

  /** The read markers of the conversations with an alert at the top. */
  async function pollReads() {
    if (!me) return;
    const gen = generation;
    let changed = false;
    for (const channel of channelsToPoll(state)) {
      try {
        const c = (await call("conversations.info", settings.userToken, { channel })).channel;
        if (gen !== generation) return;
        if (typeof c?.last_read === "string") changed = apply(onRead(state, channel, c.last_read)) || changed;
      } catch {
        // Rate limited or gone: the next poll tries again, and a deleted
        // conversation's alerts age out.
      }
    }
    if (changed) publish();
  }

  async function refreshGroups() {
    if (!me) return;
    const gen = generation;
    try {
      const list = (await call("usergroups.list", settings.userToken, { include_users: true })).usergroups ?? [];
      if (gen !== generation || !me) return;
      me.groups = list.filter((g: any) => Array.isArray(g.users) && g.users.includes(me!.userId)).map((g: any) => g.id);
    } catch {
      // Free workspaces have no user groups, and the scope is optional.
    }
  }

  function stop() {
    generation++;
    socket?.close();
    socket = null;
    me = null;
    for (const t of [readTimer, groupsTimer, toastTimer]) if (t !== null) ctx.clearTimer(t);
    readTimer = groupsTimer = toastTimer = null;
    pending = [];
    status = { state: "off" };
  }

  async function start() {
    stop();
    if (!configured()) return publish();
    const gen = generation;
    status = { state: "connecting" };
    publish();
    let auth: any;
    try {
      auth = await call("auth.test", settings.userToken);
    } catch (err) {
      if (gen !== generation) return;
      status = { state: "error", message: explain(err) };
      return publish();
    }
    if (gen !== generation) return;
    me = { userId: auth.user_id, teamId: auth.team_id, teamUrl: auth.url, groups: [], name: await userName(auth.user_id, auth.user) };
    if (gen !== generation) return;
    await refreshGroups();
    if (gen !== generation) return;
    socket = new SocketClient(settings.appToken, handleEvent, (s) => {
      if (gen !== generation) return;
      status = s;
      publish();
      // Back after a gap: catch up on what was read meanwhile.
      if (s.state === "connected") void pollReads();
    });
    socket.start();
    readTimer = ctx.setInterval(() => void pollReads(), READ_POLL_MS);
    groupsTimer = ctx.setInterval(() => void refreshGroups(), GROUPS_REFRESH_MS);
    publish();
  }

  ctx.handle("config", () => publicSettings());
  ctx.handle("snapshot", () => snapshot());
  ctx.handle("dismiss", (ids: unknown) => {
    const list = ids === "all" ? "all" : Array.isArray(ids) ? ids.filter((i): i is string => typeof i === "string") : [];
    if (apply(dismiss(state, list))) publish();
    return snapshot();
  });
  ctx.handle("reconnect", () => {
    void start();
    return snapshot();
  });
  // A token left out keeps the one saved; "" removes it.
  ctx.handle("configure", (patch: Record<string, unknown>) => {
    const merged: Record<string, unknown> = { ...settings, ...patch };
    if (typeof patch?.userToken !== "string") merged.userToken = settings.userToken;
    if (typeof patch?.appToken !== "string") merged.appToken = settings.appToken;
    for (const [field, prefix] of [["userToken", "xoxp-"], ["appToken", "xapp-"]] as const) {
      const v = patch?.[field];
      if (typeof v === "string" && v.trim() !== "" && !v.trim().startsWith(prefix))
        throw new Error(`The ${field === "userToken" ? "user OAuth token" : "app-level token"} starts with ${prefix}`);
    }
    const next = parseSettings(merged);
    const reconnect = next.userToken !== settings.userToken || next.appToken !== settings.appToken;
    // Another account's alerts are not this one's.
    if (next.userToken !== settings.userToken) {
      state = { alerts: [], threads: [] };
      save();
      userNames.clear();
      channelNames.clear();
    }
    settings = next;
    muted = compileMute(settings.mute);
    writeJson(configFile, settings, 0o600);
    fs.chmodSync(configFile, 0o600);
    if (reconnect) void start();
    else publish();
    return publicSettings();
  });

  ctx.setInterval(() => {
    if (apply(prune(state, new Date().toISOString()))) publish();
  }, PRUNE_MS);
  ctx.onDispose(stop);

  apply(prune(state, new Date().toISOString()));
  publish();
  // Not awaited: activation has 10 s, and a slow Slack must not fail it.
  void start();
}
