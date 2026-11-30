// The Slack plugin end to end, in a real Specterm, against a fake Slack on
// localhost: its Web API and a Socket Mode websocket the test sends events on.
//
// Needs a Specterm checkout with its dependencies installed and `vite build`
// run, at SPECTERM_DIR (default: a `specterm` folder next to this repo). The
// plugin is symlinked into a throwaway profile's plugins folder and switched
// on.
//
// Run: npm run build:slack && xvfb-run -a npm run e2e:slack
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";
import os from "node:os";
import fs from "node:fs";
import http from "node:http";
import { WebSocketServer } from "ws";

const pluginRoot = path.resolve(import.meta.dirname, "..");
const spectermDir = path.resolve(process.env.SPECTERM_DIR ?? path.join(pluginRoot, "../../specterm"));
if (!fs.existsSync(path.join(spectermDir, "dist", "index.html"))) {
  console.error(`No built Specterm at ${spectermDir}. Set SPECTERM_DIR and run \`npx vite build\` there.`);
  process.exit(2);
}
const { _electron: electron } = createRequire(path.join(spectermDir, "package.json"))("playwright");
const { launchOptions } = await import(pathToFileURL(path.join(spectermDir, "test", "launch.mjs")).href);

const TOGGLE_KEY = process.platform === "darwin" ? "Meta+Shift+K" : "Control+Alt+K";

const started = Date.now();
const log = (...a) => console.log(`[slack ${((Date.now() - started) / 1000).toFixed(1).padStart(5)}s]`, ...a);
const results = [];
const check = (name, pass, detail = "") => {
  results.push({ name, pass });
  log(`${pass ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};
const hard = setTimeout(() => {
  console.error("[slack] HARD TIMEOUT");
  process.exit(2);
}, Number(process.env.E2E_TIMEOUT_MS ?? 150000));
hard.unref();

async function until(what, predicate, { timeout = 10000, poll = 50 } = {}) {
  const deadline = Date.now() + timeout;
  for (;;) {
    let ok = false;
    try {
      ok = await predicate();
    } catch (_) {}
    if (ok) return true;
    if (Date.now() > deadline) {
      log(`timed out after ${timeout}ms waiting for: ${what}`);
      return false;
    }
    await new Promise((r) => setTimeout(r, poll));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- fake Slack --------------------------------------------------------------

const wss = new WebSocketServer({ port: 0, host: "127.0.0.1" });
let socket = null;
let sockets = 0;
const acks = [];
wss.on("connection", (ws) => {
  socket = ws;
  sockets++;
  ws.on("message", (m) => acks.push(JSON.parse(String(m)).envelope_id));
  ws.send(JSON.stringify({ type: "hello" }));
});
let envelope = 0;
const push = (event) => socket.send(JSON.stringify({ type: "events_api", envelope_id: `env${++envelope}`, payload: { event } }));
let tsSeq = 100;
const nextTs = () => `1764000${String(tsSeq++).padStart(3, "0")}.000100`;

const lastRead = {};
const calls = [];
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const method = req.url.replace(/^\/api\//, "");
    const params = Object.fromEntries(new URLSearchParams(body));
    calls.push({ method, auth: req.headers.authorization, params });
    const userOk = req.headers.authorization === "Bearer xoxp-user";
    const reply = (o) => res.setHeader("content-type", "application/json").end(JSON.stringify(o));
    switch (method) {
      case "apps.connections.open":
        return reply(req.headers.authorization === "Bearer xapp-app" ? { ok: true, url: `ws://127.0.0.1:${wss.address().port}/` } : { ok: false, error: "invalid_auth" });
      case "auth.test":
        return reply(userOk ? { ok: true, user_id: "UME", user: "roque", team_id: "T1", url: "https://acme.slack.com/" } : { ok: false, error: "invalid_auth" });
      case "users.info":
        return reply({ ok: true, user: { id: params.user, profile: { display_name: { UME: "Roque", UANA: "Ana" }[params.user] ?? "" }, name: params.user } });
      case "usergroups.list":
        return reply({ ok: true, usergroups: [{ id: "SDEV", users: ["UME", "UANA"] }] });
      case "conversations.info": {
        const c = params.channel;
        if (c === "DANA") return reply({ ok: true, channel: { id: c, is_im: true, user: "UANA", last_read: lastRead[c] ?? "0000000000.000000" } });
        return reply({ ok: true, channel: { id: c, name: { CENG: "eng" }[c] ?? c.toLowerCase(), last_read: lastRead[c] ?? "0000000000.000000" } });
      }
      default:
        return reply({ ok: false, error: "unknown_method" });
    }
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

// --- fixture -----------------------------------------------------------------

const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "specterm-slack-home-"));
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "specterm-slack-"));
fs.mkdirSync(path.join(userDataDir, "plugins"));
fs.symlinkSync(pluginRoot, path.join(userDataDir, "plugins", "slack"), "dir");
fs.writeFileSync(path.join(userDataDir, "plugins.json"), JSON.stringify({ enabled: { slack: true }, contributions: [] }));
const dataDir = path.join(userDataDir, "plugin-data", "slack");
// A stand-in `claude` first on PATH, for Ask Claude: it appends its arguments
// (\x1f-separated) to a log and exits, so no real Claude runs. POSIX only.
const WIN = process.platform === "win32";
const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "specterm-slack-bin-"));
const claudeLog = path.join(binDir, "calls.log");
fs.writeFileSync(
  path.join(binDir, "claude"),
  `#!/bin/sh\n{ for a in "$@"; do printf '%s\\037' "$a"; done; printf '\\n'; } >> "${claudeLog}"\n`,
  { mode: 0o755 }
);
const env = {
  HOME: fakeHome,
  USERPROFILE: fakeHome,
  ...(WIN ? {} : { SHELL: "/bin/bash", PATH: `${binDir}:${process.env.PATH}` }),
  SPECTERM_SLACK_API_URL: `http://127.0.0.1:${server.address().port}/api`,
  SPECTERM_SLACK_READ_POLL_MS: "500",
};

// --- run ---------------------------------------------------------------------

let app;
try {
  app = await electron.launch(launchOptions(spectermDir, userDataDir, { env }));
  const win = await app.firstWindow();
  win.on("pageerror", (e) => log("PAGEERROR:", e.message));
  const invoke = (method, ...args) => win.evaluate(([m, a]) => window.specterm.pluginInvoke("slack", m, a), [method, args]);
  const button = win.locator('.tab-plugin[data-plugin="slack"]');
  const badge = async () => {
    const el = button.locator(".tab-icon-count");
    // A short timeout: the count can vanish between the two reads, and
    // textContent() would wait 30 s for it to come back.
    return (await el.count()) ? el.textContent({ timeout: 300 }).catch(() => null) : null;
  };
  const toast = win.locator('.plugin-toast[data-plugin="slack"]');
  const toastTitle = async () => {
    const el = toast.locator(".plugin-toast-title");
    return (await el.count()) ? el.textContent({ timeout: 300 }).catch(() => null) : null;
  };
  const view = win.locator('.plugin-view[data-plugin="slack"]');
  const closeView = async () => {
    if (await view.isVisible()) await win.keyboard.press(TOGGLE_KEY);
    await until("view closed", async () => (await view.count()) === 0);
  };
  const toastGone = () => until("toast gone", async () => !(await toast.isVisible()), { timeout: 10000 });

  check("the Slack button is in the tab bar", await until("button", () => button.isVisible(), { timeout: 20000 }));
  await win.waitForSelector(".xterm", { timeout: 20000 });

  // 1. Not set up: the panel asks for the tokens.
  await win.keyboard.press(TOGGLE_KEY);
  check("the shortcut opens the panel", await until("view", () => view.isVisible()));
  check("unconfigured, it shows the settings", await until("form", async () => (await view.locator('input[name="userToken"]').count()) === 1));

  // 2. A bot token where the user token goes is refused with why.
  await view.locator('input[name="userToken"]').fill("xoxb-bot");
  await view.locator('input[name="appToken"]').fill("xapp-app");
  await view.locator('button[type="submit"]').click();
  check("a token of the wrong kind is refused", await until("error", async () => /starts with xoxp-/.test(await view.textContent())));

  // 3. Saved: written for the host only, and it connects.
  await view.locator('input[name="userToken"]').fill("xoxp-user");
  await view.locator('input[name="appToken"]').fill("xapp-app");
  await view.locator('button[type="submit"]').click();
  check("saving connects", await until("socket", () => socket !== null));
  check("the panel says who it listens as", await until("listening", async () => /Listening as Roque/.test(await view.textContent())), (await view.textContent()).slice(0, 200));
  const cfgFile = path.join(dataDir, "config.json");
  check("the settings file is readable only by the user", process.platform === "win32" || (fs.statSync(cfgFile).mode & 0o777) === 0o600);
  const cfg = await invoke("config");
  check("the panel never gets the tokens back", cfg.hasUserToken && cfg.hasAppToken && !("userToken" in cfg) && !("appToken" in cfg), JSON.stringify(cfg));
  check("nothing yet: the panel says so", /Nothing unseen/.test(await view.textContent()));
  await closeView();

  // 4. Chatter: acknowledged, no alert.
  push({ type: "message", channel: "CENG", channel_type: "channel", user: "UANA", text: "lunch?", ts: nextTs() });
  check("each envelope is acknowledged", await until("ack", () => acks.includes("env1")));
  await sleep(2000);
  check("chatter shows no toast", !(await toast.isVisible()));
  check("and no badge", (await badge()) === null);

  // 5. A mention: a toast and a badge.
  const mentionTs = nextTs();
  push({ type: "message", channel: "CENG", channel_type: "channel", user: "UANA", text: "<@UME> can you review?", ts: mentionTs });
  check("a mention toasts", await until("toast", async () => (await toastTitle()) === "Ana in #eng"), String(await toastTitle()));
  check("with its text", /@Roque can you review\?/.test(await toast.textContent()));
  check("and badges the button", await until("badge", async () => (await badge()) === "1"));
  await toastGone();

  // 6. A DM, then a user-group mention close behind it: one toast.
  const dmTs = nextTs();
  push({ type: "message", channel: "DANA", channel_type: "im", user: "UANA", text: "got a minute?", ts: dmTs });
  await sleep(200);
  push({ type: "message", channel: "COPS", channel_type: "channel", user: "UANA", text: "<!subteam^SDEV|@dev> deploy at 5", ts: nextTs() });
  check("messages close together share a toast", await until("toast", async () => (await toastTitle()) === "Ana in #cops"), String(await toastTitle()));
  check("that counts the other", /\+1/.test(await toast.textContent()), await toast.textContent());
  check("the badge counts all three", await until("badge 3", async () => (await badge()) === "3"));

  // 7. The toast opens the panel on that conversation; the menu.
  await toast.click();
  await win.mouse.move(400, 400);
  check("the toast opens the panel", await until("view", () => view.isVisible()));
  const dmHead = view.locator('[data-group="DANA"] .sk-incident-head');
  check("listing the DM by the person's name", await until("dm row", async () => (await dmHead.textContent())?.includes("Ana")));
  // E2E_SHOT=<dir> saves what the panel looks like, for a look by eye.
  if (process.env.E2E_SHOT) await view.screenshot({ path: path.join(process.env.E2E_SHOT, "slack-panel.png") });
  await dmHead.click({ button: "right" });
  const menu = win.locator(".sp-menu");
  check("a right click opens the menu", await until("menu", () => menu.isVisible()));
  const items = await menu.locator(".sp-menu-item").allTextContents();
  check(
    "with Ask Claude, Open in Slack, Dismiss and Copy",
    ["Ask Claude about it", "Open in Slack", "Dismiss", "Copy text", "Copy link"].every((t) => items.includes(t)),
    JSON.stringify(items)
  );
  await win.keyboard.press("Escape");
  check("Escape closes it", await until("menu gone", async () => (await menu.count()) === 0));

  // Ask Claude: through the host's askClaude where it has one (plugin API
  // 1.5), with the messages' text as a context file; on an older host, a tab
  // with the prompt (links only) alone.
  if (WIN) {
    log("SKIP  Ask Claude run — the stand-in claude is a POSIX script");
  } else {
    await dmHead.click({ button: "right" });
    await until("menu", () => menu.isVisible());
    await menu.locator(".sp-menu-item", { hasText: "Ask Claude about it" }).click();
    const ran = await until("claude ran", () => fs.existsSync(claudeLog) && fs.readFileSync(claudeLog, "utf8").includes("\n"));
    const prompt = ran ? fs.readFileSync(claudeLog, "utf8").split("\x1f")[0] : "";
    const file = /^Read (\S+?): /.exec(prompt)?.[1];
    if (file) {
      check(
        "Ask Claude runs claude with the message's link, and its text in the file it names",
        /this Slack message .*https?:\/\/\S+/.test(prompt) && !prompt.includes("got a minute") && fs.readFileSync(file, "utf8").includes("got a minute?"),
        prompt
      );
    } else {
      check("Ask Claude runs claude with the message's link (older host: no context file)", ran && /this Slack message .*https?:\/\/\S+/.test(prompt), prompt);
    }
  }

  // 8. Answering the DM clears it.
  push({ type: "message", channel: "DANA", channel_type: "im", user: "UME", text: "sure", ts: nextTs() });
  check("answering a DM clears it", await until("badge 2", async () => (await badge()) === "2"));
  check("and its row", await until("dm row gone", async () => (await view.locator('[data-group="DANA"]').count()) === 0));

  // 9. Reading past the mention in Slack clears it.
  lastRead.CENG = mentionTs;
  check("reading past it in Slack clears it", await until("badge 1", async () => (await badge()) === "1", { timeout: 5000 }));

  // 10. Dismissed from the menu.
  const opsHead = view.locator('[data-group="COPS"] .sk-incident-head');
  await opsHead.click({ button: "right" });
  await menu.locator(".sp-menu-item", { hasText: /^Dismiss$/ }).click();
  check("Dismiss clears the last one", await until("no badge", async () => (await badge()) === null));
  check("and the panel is empty", await until("empty", async () => /Nothing unseen/.test(await view.textContent())));
  await closeView();

  // 11. A reaction clears a mention.
  const reactTs = nextTs();
  push({ type: "message", channel: "CENG", channel_type: "channel", user: "UANA", text: "<@UME> thoughts?", ts: reactTs });
  await until("badge 1", async () => (await badge()) === "1");
  push({ type: "reaction_added", user: "UME", reaction: "eyes", item: { type: "message", channel: "CENG", ts: reactTs } });
  check("reacting to a mention clears it", await until("no badge", async () => (await badge()) === null));
  await toastGone();

  // 12. The socket drops: it reconnects, and alerts keep coming.
  const before = sockets;
  socket.terminate();
  check("a dropped socket reconnects", await until("reconnected", () => sockets > before, { timeout: 8000 }));
  await sleep(300);
  push({ type: "message", channel: "DANA", channel_type: "im", user: "UANA", text: "still there?", ts: nextTs() });
  check("and alerts after it", await until("toast", async () => (await toastTitle()) === "Ana"), String(await toastTitle()));
  check("the badge is 1", await until("badge 1", async () => (await badge()) === "1"));
  await toastGone();

  // 13. A restart keeps what is unseen, without a repeat toast.
  await app.close();
  socket = null;
  app = await electron.launch(launchOptions(spectermDir, userDataDir, { env }));
  const win2 = await app.firstWindow();
  const button2 = win2.locator('.tab-plugin[data-plugin="slack"]');
  await until("button again", () => button2.isVisible(), { timeout: 20000 });
  check("after a restart it connects again", await until("socket", () => socket !== null, { timeout: 15000 }));
  check("the badge is back", await until("badge", async () => (await button2.locator(".tab-icon-count").textContent({ timeout: 300 })) === "1"));
  await sleep(500);
  check("with no repeat toast", !(await win2.locator('.plugin-toast[data-plugin="slack"]').isVisible()));
  check("no Web API call carried the app token but the socket's", calls.every((c) => c.method === "apps.connections.open" || c.auth === "Bearer xoxp-user"));
} catch (err) {
  check(`no exception (${err.message})`, false);
} finally {
  await app?.close().catch(() => {});
  server.close();
  wss.close();
}

const failed = results.filter((r) => !r.pass).length;
console.log(`===== ${results.length - failed} passed, ${failed} failed =====`);
process.exit(failed ? 1 : 0);
