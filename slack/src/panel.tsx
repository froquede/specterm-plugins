import { createMemo, createRoot, createSignal, For, Show } from "solid-js";
import { render } from "solid-js/web";
import IconX from "lucide-solid/icons/x";
import IconCheckCheck from "lucide-solid/icons/check-check";
import IconExternal from "lucide-solid/icons/external-link";
import IconChevronRight from "lucide-solid/icons/chevron-right";
import type { PluginPanelApi } from "../../shared/specterm-plugin-api.ts";
import { ContextMenu, menuAt, opensMenu, type MenuItem, type MenuRequest } from "../../shared/context-menu.tsx";
import { askClaude, canAskClaude } from "../../shared/ask-claude.ts";
import { type Alert, KIND_LABEL, groupKey, permalink } from "./engine.ts";
import type { PublicSettings, Snapshot } from "./host.ts";
import "../../shared/context-menu.css";
import "./panel.css";

// The Slack panel: the conversations with something unseen, newest first,
// and the settings. The host listens and decides; the panel only shows its
// snapshot, sends settings and dismissals back, and offers a right-click menu
// on every conversation and message.

const README = "https://github.com/froquede/specterm-plugins/tree/main/slack#setting-it-up";

// Module-level on purpose: Specterm keeps this module loaded after the view
// closes, so a reopen paints what it already has.
const store = createRoot(() => {
  const [snap, setSnap] = createSignal<Snapshot | null>(null);
  const [config, setConfig] = createSignal<PublicSettings | null>(null);
  const [open, setOpen] = createSignal<Set<string>>(new Set());
  const [showSettings, setShowSettings] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [menu, setMenu] = createSignal<MenuRequest | null>(null);
  return { snap, setSnap, config, setConfig, open, setOpen, showSettings, setShowSettings, error, setError, menu, setMenu };
});

// Where "Ask Claude" opens its terminal: the directory of the pane in use.
let activeCwd: string | null = null;

const toggle = (id: string, force?: boolean) =>
  store.setOpen((s) => {
    const n = new Set(s);
    if (force ?? !n.has(id)) n.add(id);
    else n.delete(id);
    return n;
  });

function ago(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} d`;
}

interface Group {
  key: string;
  title: string;
  alerts: Alert[];
  latest: Alert;
}

function titleOf(a: Alert): string {
  if (a.kind === "dm") return a.channelName || a.userName;
  return a.threadTs ? `Thread in ${a.channelName}` : a.channelName;
}

const teamUrl = () => store.snap()?.me?.teamUrl ?? "";
const link = (a: Alert) => permalink(teamUrl(), a);

/** The prompt names the messages only by link: it goes on a command line, so
 *  nothing anyone wrote may be in it. Their text goes as context instead, on a
 *  host that takes it (plugin API 1.5), so Claude has the messages even
 *  without a Slack connection of its own; the links still let it read the
 *  thread around them when it has one. */
function askClaudePrompt(alerts: Alert[]): string {
  const links = alerts.slice(-5).map(link).join(" ");
  const one = alerts.length === 1;
  return (
    `Read ${one ? "this Slack message" : "these Slack messages"} and the thread around ${one ? "it" : "them"} with your Slack tools: ${links}. ` +
    `Tell me who wants what from me and what I need to know to answer, then wait. Do not post, react or mark anything in Slack.`
  );
}

function askClaudeContext(alerts: Alert[], text: string): string {
  const links = alerts.slice(-5).map(link).join("\n");
  return `Slack messages, as shown in Specterm:\n\n${text}\n\nLinks:\n${links}\n`;
}

function menuFor(api: PluginPanelApi, e: MouseEvent | KeyboardEvent, alerts: Alert[], text: string) {
  e.preventDefault();
  e.stopPropagation();
  const items: MenuItem[] = [];
  const latest = alerts[alerts.length - 1];
  const prompt = teamUrl() ? askClaudePrompt(alerts) : "";
  if (prompt && canAskClaude(api, prompt)) {
    const context = askClaudeContext(alerts, text);
    items.push({ label: "Ask Claude about it", run: () => void askClaude(api, { prompt, context, cwd: activeCwd ?? undefined }) });
  }
  if (teamUrl()) items.push({ label: "Open in Slack", run: () => api.openExternal(link(latest)) });
  items.push({ label: alerts.length === 1 ? "Dismiss" : `Dismiss ${alerts.length}`, run: () => dismiss(api, alerts.map((a) => a.id)) });
  items.push("separator");
  const copy = (s: string) => void (api.copyText ? api.copyText(s) : navigator.clipboard.writeText(s)).catch(() => {});
  items.push({ label: "Copy text", run: () => copy(text) });
  if (teamUrl()) items.push({ label: "Copy link", run: () => copy(link(latest)) });
  store.setMenu({ ...menuAt(e), items });
}

function dismiss(api: PluginPanelApi, ids: string[] | "all") {
  api.invoke("dismiss", ids).then((s) => store.setSnap(s as Snapshot), (err) => store.setError(String(err)));
}

const lineOf = (a: Alert) => `${a.userName}: ${a.text}`;

function MessageRow(props: { api: PluginPanelApi; alert: Alert }) {
  const a = () => props.alert;
  return (
    <li
      class="sk-problem"
      tabIndex={0}
      title={`${KIND_LABEL[a().kind]} · ${new Date(a().at).toLocaleString()}`}
      onContextMenu={(e) => menuFor(props.api, e, [a()], lineOf(a()))}
      onKeyDown={(e) => opensMenu(e) && menuFor(props.api, e, [a()], lineOf(a()))}
      onDblClick={() => teamUrl() && props.api.openExternal(link(a()))}
    >
      <span class="sk-problem-text">
        <span class="sk-who">{a().userName}</span> {a().text}
      </span>
      <span class="sk-since">{ago(a().at)}</span>
    </li>
  );
}

function GroupRow(props: { api: PluginPanelApi; group: Group }) {
  const g = () => props.group;
  const expanded = () => store.open().has(g().key);
  const text = () => [g().title, ...g().alerts.map(lineOf)].join("\n");
  return (
    <div class="sk-incident" data-group={g().key}>
      <button
        class="sk-incident-head"
        classList={{ expanded: expanded() }}
        onClick={() => toggle(g().key)}
        onDblClick={() => teamUrl() && props.api.openExternal(link(g().latest))}
        onContextMenu={(e) => menuFor(props.api, e, g().alerts, text())}
        onKeyDown={(e) => opensMenu(e) && menuFor(props.api, e, g().alerts, text())}
        title={KIND_LABEL[g().latest.kind]}
      >
        <IconChevronRight size={12} />
        <span class="sk-dot" data-kind={g().latest.kind} />
        <span class="sk-incident-title">{g().title}</span>
        <Show when={g().alerts.length > 1}>
          <span class="sk-count">{g().alerts.length}</span>
        </Show>
        <span class="sk-since">{ago(g().latest.at)}</span>
      </button>
      <Show
        when={expanded()}
        fallback={
          <div class="sk-preview">
            <span class="sk-who">{g().latest.userName}</span> {g().latest.text}
          </div>
        }
      >
        <ul class="sk-checks">
          <For each={g().alerts}>{(a) => <MessageRow api={props.api} alert={a} />}</For>
        </ul>
      </Show>
    </div>
  );
}

function SettingsForm(props: { api: PluginPanelApi }) {
  const c = () => store.config();
  let form!: HTMLFormElement;
  const [saving, setSaving] = createSignal(false);

  const submit = (e: SubmitEvent) => {
    e.preventDefault();
    const f = new FormData(form);
    const patch: Record<string, unknown> = {
      alertThreads: f.get("alertThreads") === "on",
      alertBroadcasts: f.get("alertBroadcasts") === "on",
      toastText: f.get("toastText") === "on",
      mute: String(f.get("mute") ?? ""),
    };
    for (const name of ["userToken", "appToken"]) {
      const v = String(f.get(name) ?? "").trim();
      if (v !== "") patch[name] = v;
    }
    if (f.get("clearTokens") === "on") patch.userToken = patch.appToken = "";
    setSaving(true);
    props.api
      .invoke("configure", patch)
      .then(
        (cfg) => {
          store.setConfig(cfg as PublicSettings);
          store.setError(null);
          store.setShowSettings(false);
          form.reset();
        },
        (err) => store.setError(err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") : String(err))
      )
      .finally(() => setSaving(false));
  };

  return (
    <Show when={c()} keyed>
      {(cfg) => (
        <form class="sk-settings" ref={form} onSubmit={submit}>
          <label class="sk-field">
            <span>User OAuth token</span>
            <input class="sk-input" name="userToken" type="password" autocomplete="off" placeholder={cfg.hasUserToken ? "saved (type to replace)" : "xoxp-…"} />
          </label>
          <label class="sk-field">
            <span>App-level token</span>
            <input class="sk-input" name="appToken" type="password" autocomplete="off" placeholder={cfg.hasAppToken ? "saved (type to replace)" : "xapp-…"} />
            <small>
              Both come from a Slack app of your own.{" "}
              <a href={README} onClick={(e) => (e.preventDefault(), props.api.openExternal(README))}>
                How to make it
              </a>
            </small>
          </label>
          <Show when={cfg.hasUserToken || cfg.hasAppToken}>
            <label class="sk-check">
              <input type="checkbox" name="clearTokens" /> Remove the saved tokens
            </label>
          </Show>
          <label class="sk-check">
            <input type="checkbox" name="alertThreads" checked={cfg.alertThreads} /> Replies in threads I'm in
          </label>
          <label class="sk-check">
            <input type="checkbox" name="alertBroadcasts" checked={cfg.alertBroadcasts} /> @here, @channel and @everyone
          </label>
          <label class="sk-check">
            <input type="checkbox" name="toastText" checked={cfg.toastText} /> Show the message in toasts
          </label>
          <label class="sk-field">
            <span>Never alert in</span>
            <textarea class="sk-input" name="mute" rows="3" placeholder={"channel names, one per line\nalerts-*"}>
              {cfg.mute.join("\n")}
            </textarea>
            <small>* matches anything. DMs are never muted.</small>
          </label>
          <div class="sk-row">
            <button class="sk-btn sk-btn-primary" type="submit" disabled={saving()}>
              {saving() ? "Saving…" : "Save"}
            </button>
            <Show when={store.snap()?.configured}>
              <button class="sk-btn" type="button" onClick={() => store.setShowSettings(false)}>
                Cancel
              </button>
            </Show>
          </div>
        </form>
      )}
    </Show>
  );
}

function statusText(s: Snapshot): string {
  switch (s.status.state) {
    case "connected":
      return s.me ? `Listening as ${s.me.name}` : "Listening";
    case "connecting":
      return "Connecting…";
    case "error":
      return s.status.message;
    default:
      return "Off";
  }
}

function SlackPanel(props: { api: PluginPanelApi }) {
  const s = () => store.snap();
  const groups = createMemo<Group[]>(() => {
    const by = new Map<string, Alert[]>();
    for (const a of s()?.alerts ?? []) {
      const k = groupKey(a);
      const list = by.get(k);
      if (list) list.push(a);
      else by.set(k, [a]);
    }
    return [...by.entries()]
      .map(([key, alerts]) => {
        const latest = alerts[alerts.length - 1];
        return { key, alerts, latest, title: titleOf(latest) };
      })
      .sort((a, b) => b.latest.at.localeCompare(a.latest.at));
  });

  return (
    <div class="sk-panel">
      <div class="sk-header">
        <span class="sk-title">Slack</span>
        <Show when={s()?.configured}>
          <Show when={(s()?.alerts.length ?? 0) > 0}>
            <button class="sk-icon-btn" title="Dismiss all" onClick={() => dismiss(props.api, "all")}>
              <IconCheckCheck size={14} />
            </button>
          </Show>
          <Show when={teamUrl()}>
            <button class="sk-icon-btn" title="Open Slack" onClick={() => props.api.openExternal(teamUrl())}>
              <IconExternal size={14} />
            </button>
          </Show>
        </Show>
        <button class="sk-icon-btn" title="Close" onClick={() => props.api.close()}>
          <IconX size={14} />
        </button>
      </div>

      <div class="sk-scroll">
        <Show when={store.error()}>
          <div class="sk-error">{store.error()}</div>
        </Show>

        <Show when={s()?.configured && !store.showSettings()}>
          <div class="sk-status">
            <span class="sk-dot" data-state={s()!.status.state} />
            <span>{statusText(s()!)}</span>
            <Show when={s()!.status.state === "error"}>
              <button class="sk-btn" onClick={() => props.api.invoke("reconnect")}>
                Retry
              </button>
            </Show>
          </div>

          <Show when={groups().length > 0} fallback={<div class="sk-empty">Nothing unseen.</div>}>
            <div class="sk-incidents">
              <For each={groups()}>{(g) => <GroupRow api={props.api} group={g} />}</For>
            </div>
          </Show>

          <button class="sk-section-toggle" onClick={() => store.setShowSettings(true)}>
            <IconChevronRight size={12} />
            Settings
          </button>
        </Show>

        <Show when={s() && (!s()!.configured || store.showSettings())}>
          <Show when={!s()!.configured}>
            <div class="sk-empty">Get told here when someone mentions you, DMs you or replies in your threads.</div>
          </Show>
          <SettingsForm api={props.api} />
        </Show>
      </div>
      <Show when={store.menu()}>{(m) => <ContextMenu menu={m()} onClose={() => store.setMenu(null)} />}</Show>
    </div>
  );
}

/** Specterm's entry point: render into the element it gives us; the returned
 *  function is called when the view closes. */
export function mount(el: HTMLElement, api: PluginPanelApi): () => void {
  const offChanged = api.on("changed", (snap) => store.setSnap(snap as Snapshot));
  const offCwd = api.onActiveCwd((cwd) => (activeCwd = cwd));
  // A clicked toast: show its conversation open.
  const offReveal = api.onReveal((payload) => {
    const key = (payload as { group?: unknown } | null)?.group;
    if (typeof key === "string") {
      store.setShowSettings(false);
      toggle(key, true);
      queueMicrotask(() => el.querySelector(`[data-group="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" }));
    }
  });
  api.invoke("snapshot").then((snap) => store.setSnap(snap as Snapshot), (err) => store.setError(String(err)));
  api.invoke("config").then((cfg) => store.setConfig(cfg as PublicSettings), (err) => store.setError(String(err)));
  const dispose = render(() => <SlackPanel api={api} />, el);
  return () => {
    dispose();
    offChanged();
    offCwd();
    offReveal();
    store.setMenu(null);
  };
}
