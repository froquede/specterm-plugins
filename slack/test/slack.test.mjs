// The alert rules (src/engine.ts), the settings (src/settings.ts), and the
// Socket Mode client (src/slack.ts) against a fake Slack on localhost.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { WebSocketServer } from "ws";
import {
  EMPTY,
  MAX_ALERTS,
  channelsToPoll,
  classify,
  cmpTs,
  dismiss,
  onMessage,
  onReaction,
  onRead,
  parseState,
  permalink,
  prune,
  readable,
  toastFor,
} from "../src/engine.ts";
import { compileMute, parseSettings } from "../src/settings.ts";
import { SocketClient, call } from "../src/slack.ts";
import { claudeCommand } from "../../shared/ask-claude.ts";

const ME = { userId: "UME", teamId: "T1", teamUrl: "https://acme.slack.com/", groups: ["SDEV"] };
const S = { alertBroadcasts: false, alertThreads: true };
const NOW = "2026-11-25T12:00:00.000Z";
const names = (over = {}) => ({ user: "Ana", channel: "#eng", users: {}, ...over });
const never = () => false;
let seq = 1;
const msg = (over = {}) => ({ type: "message", channel: "C1", channel_type: "channel", user: "UANA", text: "hi", ts: `1764000000.${String(seq++).padStart(6, "0")}`, ...over });
const run = (state, e, opts = {}) => onMessage(state, e, ME, opts.s ?? S, opts.names ?? names(), opts.muted ?? never, NOW);

test("DMs, group DMs, mentions and user-group mentions alert; chatter doesn't", () => {
  assert.equal(classify(msg({ channel_type: "im" }), ME, [], S), "dm");
  assert.equal(classify(msg({ channel_type: "mpim" }), ME, [], S), "group-dm");
  assert.equal(classify(msg({ text: "ping <@UME> please" }), ME, [], S), "mention");
  assert.equal(classify(msg({ text: "<@UME|roque> look" }), ME, [], S), "mention");
  assert.equal(classify(msg({ text: "<!subteam^SDEV|@dev> deploy?" }), ME, [], S), "group");
  assert.equal(classify(msg({ text: "<@UMEX> is someone else" }), ME, [], S), null);
  assert.equal(classify(msg({ text: "just talking" }), ME, [], S), null);
});

test("broadcasts alert only when switched on", () => {
  const e = msg({ text: "<!here> standup" });
  assert.equal(classify(e, ME, [], S), null);
  assert.equal(classify(e, ME, [], { ...S, alertBroadcasts: true }), "broadcast");
  assert.equal(classify(msg({ text: "<!channel|channel> x" }), ME, [], { ...S, alertBroadcasts: true }), "broadcast");
});

test("replies in a thread the user started or posted in alert, unless switched off", () => {
  const started = msg({ thread_ts: "1764000000.000001", parent_user_id: "UME" });
  assert.equal(classify(started, ME, [], S), "thread");
  assert.equal(classify(started, ME, [], { ...S, alertThreads: false }), null);
  const other = msg({ thread_ts: "1764000000.000002", parent_user_id: "UBOB" });
  assert.equal(classify(other, ME, [], S), null);
  assert.equal(classify(other, ME, ["C1:1764000000.000002"], S), "thread");
});

test("posting in a thread makes later replies there alert", () => {
  const thread = "1764000001.000000";
  let r = run(EMPTY, msg({ user: "UME", thread_ts: thread }));
  assert.deepEqual(r.state.threads, [`C1:${thread}`]);
  r = run(r.state, msg({ thread_ts: thread, parent_user_id: "UBOB" }));
  assert.equal(r.added?.kind, "thread");
});

test("an alert keeps who, where and readable text, and a repeat delivery doesn't double it", () => {
  const e = msg({ text: "<@UME> see <#C9|ops> &amp; <https://x.test|the doc>" });
  const r = run(EMPTY, e, { names: names({ users: { UME: "roque" } }) });
  assert.equal(r.added.text, "@roque see #ops & the doc");
  assert.equal(r.added.userName, "Ana");
  assert.equal(r.added.channelName, "#eng");
  assert.equal(r.added.id, `C1:${e.ts}`);
  assert.equal(run(r.state, e).added, null);
});

test("joins, edits and the user's own messages never alert", () => {
  assert.equal(run(EMPTY, msg({ subtype: "channel_join", text: "<@UME> joined" })).added, null);
  assert.equal(run(EMPTY, msg({ subtype: "message_changed", text: "<@UME>" })).added, null);
  assert.equal(run(EMPTY, msg({ user: "UME", channel_type: "im" })).added, null);
  assert.ok(run(EMPTY, msg({ subtype: "bot_message", user: undefined, bot_id: "B1", channel_type: "im" })).added);
});

test("muted channels don't alert, DMs can't be muted", () => {
  const muted = compileMute(["eng", "alerts-*"]);
  assert.equal(run(EMPTY, msg({ text: "<@UME>" }), { muted }).added, null);
  assert.equal(run(EMPTY, msg({ text: "<@UME>" }), { muted, names: names({ channel: "#alerts-prod" }) }).added, null);
  assert.ok(run(EMPTY, msg({ text: "<@UME>" }), { muted, names: names({ channel: "#random" }) }).added);
  assert.ok(run(EMPTY, msg({ channel_type: "im" }), { muted: () => true, names: names({ channel: "Ana" }) }).added);
});

test("answering in the conversation clears what came before it there, and only there", () => {
  let st = EMPTY;
  const a = msg({ text: "<@UME> 1" });
  const inThread = msg({ text: "<@UME> 2", thread_ts: "1764000000.900000" });
  const elsewhere = msg({ channel: "C2", text: "<@UME> 3" });
  for (const e of [a, inThread, elsewhere]) st = run(st, e).state;
  assert.equal(st.alerts.length, 3);
  // Top-level answer in C1: clears a, not the thread nor C2.
  let r = run(st, msg({ user: "UME" }));
  assert.deepEqual(r.cleared, [`C1:${a.ts}`]);
  // Answer in the thread clears the thread's.
  r = run(r.state, msg({ user: "UME", thread_ts: "1764000000.900000" }));
  assert.deepEqual(r.cleared, [`C1:${inThread.ts}`]);
  assert.deepEqual(r.state.alerts.map((x) => x.channel), ["C2"]);
});

test("replying in the thread of a top-level mention clears it", () => {
  const m = msg({ text: "<@UME> can you?" });
  const st = run(EMPTY, m).state;
  const r = run(st, msg({ user: "UME", thread_ts: m.ts }));
  assert.deepEqual(r.cleared, [`C1:${m.ts}`]);
});

test("a message older than the user's answer is the only one cleared", () => {
  const later = msg({ text: "<@UME> later", ts: "1764000099.000000" });
  const st = run(EMPTY, later).state;
  assert.deepEqual(run(st, msg({ user: "UME", ts: "1764000050.000000" })).cleared, []);
});

test("reacting, reading past, deleting and dismissing clear alerts", () => {
  const a = msg({ text: "<@UME> a", ts: "1764000010.000000" });
  const b = msg({ text: "<@UME> b", ts: "1764000020.000000" });
  const t = msg({ text: "<@UME> t", ts: "1764000030.000000", thread_ts: "1764000005.000000" });
  const st = [a, b, t].reduce((s, e) => run(s, e).state, EMPTY);
  assert.deepEqual(channelsToPoll(st), ["C1"]);
  assert.deepEqual(onReaction(st, { user: "UOTHER", item: { type: "message", channel: "C1", ts: a.ts } }, ME).cleared, []);
  assert.deepEqual(onReaction(st, { user: "UME", item: { type: "message", channel: "C1", ts: a.ts } }, ME).cleared, [`C1:${a.ts}`]);
  // Read up to a: a goes; b is past the marker; the thread has its own.
  assert.deepEqual(onRead(st, "C1", "1764000015.000000").cleared, [`C1:${a.ts}`]);
  assert.deepEqual(onRead(st, "C1", "1764000099.000000").cleared, [`C1:${a.ts}`, `C1:${b.ts}`]);
  assert.deepEqual(onRead(st, "C1", "0000000000.000000").cleared, []);
  assert.deepEqual(run(st, msg({ subtype: "message_deleted", deleted_ts: b.ts, user: undefined })).cleared, [`C1:${b.ts}`]);
  assert.deepEqual(dismiss(st, [`C1:${t.ts}`]).cleared, [`C1:${t.ts}`]);
  assert.equal(dismiss(st, "all").state.alerts.length, 0);
});

test("alerts age out after a week and are capped", () => {
  const st = { ...EMPTY, alerts: [{ ...run(EMPTY, msg({ text: "<@UME>" })).added, at: "2026-11-10T00:00:00.000Z" }] };
  assert.equal(prune(st, NOW).state.alerts.length, 0);
  let s = EMPTY;
  for (let i = 0; i < MAX_ALERTS + 5; i++) s = run(s, msg({ channel_type: "im" })).state;
  assert.equal(s.alerts.length, MAX_ALERTS);
});

test("timestamps compare exactly, past what a float holds", () => {
  assert.ok(cmpTs("1764000000.000001", "1764000000.000002") < 0);
  assert.equal(cmpTs("1764000000.1", "1764000000.100000"), 0);
  assert.ok(cmpTs("999999999.999999", "1000000000.000000") < 0);
});

test("permalinks are Slack's, threads included", () => {
  assert.equal(permalink(ME.teamUrl, { channel: "C1", ts: "1764000000.123456", threadTs: null }), "https://acme.slack.com/archives/C1/p1764000000123456");
  assert.equal(
    permalink("https://acme.slack.com", { channel: "C1", ts: "1764000001.000001", threadTs: "1764000000.123456" }),
    "https://acme.slack.com/archives/C1/p1764000001000001?thread_ts=1764000000.123456&cid=C1"
  );
});

test("Ask Claude's command line takes the links as they are", () => {
  const url = permalink(ME.teamUrl, { channel: "C1", ts: "1764000001.000001", threadTs: "1764000000.123456" });
  assert.equal(claudeCommand(`Read this Slack message: ${url}. Then wait.`), `claude "Read this Slack message: ${url}. Then wait."`);
});

test("toasts: the latest message, how many more, text only when wanted", () => {
  const a = run(EMPTY, msg({ text: "<@UME> one" })).added;
  const b = run(EMPTY, msg({ channel_type: "im", text: "two" }), { names: names({ channel: "Ana" }) }).added;
  assert.deepEqual(toastFor([a, b], true), { title: "Ana", tag: "DM", body: "two", more: 1, payload: { group: b.channel } });
  assert.deepEqual(toastFor([a], false), { title: "Ana in #eng", tag: "mention", body: undefined, more: undefined, payload: { group: "C1" } });
  assert.equal(toastFor([], true), null);
});

test("readable(): Slack's markup as text, cut short", () => {
  assert.equal(readable("<!here|here> <!subteam^S1|@dev> <mailto:a@b.c|a@b.c> <https://x.y>", {}), "@here @dev a@b.c https://x.y");
  assert.equal(readable("x".repeat(500), {}).length, 300);
});

test("state from disk: broken entries dropped, ids rebuilt", () => {
  const st = parseState({ alerts: [{ channel: "C1", ts: "1.2", kind: "nope" }, null, { ts: 3 }], threads: ["C1:1", 5] });
  assert.equal(st.alerts.length, 1);
  assert.equal(st.alerts[0].id, "C1:1.2");
  assert.equal(st.alerts[0].kind, "mention");
  assert.deepEqual(st.threads, ["C1:1"]);
  assert.deepEqual(parseState("garbage"), EMPTY);
});

test("settings: tokens of the wrong kind dropped, defaults filled", () => {
  const s = parseSettings({ userToken: "xoxb-bot", appToken: " xapp-1 ", mute: "#general\n\nalerts-*\ngeneral", alertThreads: false });
  assert.equal(s.userToken, "");
  assert.equal(s.appToken, "xapp-1");
  assert.deepEqual(s.mute, ["general", "alerts-*"]);
  assert.equal(s.alertThreads, false);
  assert.equal(s.toastText, true);
  assert.equal(compileMute(["Gen*"])("#general"), true);
});

// --- Socket Mode against a fake Slack ----------------------------------------

async function fakeSlack(onSocket) {
  const wss = new WebSocketServer({ port: 0 });
  const sockets = [];
  wss.on("connection", (ws) => {
    sockets.push(ws);
    onSocket(ws, sockets.length);
  });
  const opened = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      opened.push({ path: req.url, auth: req.headers.authorization });
      res.setHeader("content-type", "application/json");
      if (req.url === "/api/apps.connections.open") {
        if (req.headers.authorization !== "Bearer xapp-good") return res.end(JSON.stringify({ ok: false, error: "invalid_auth" }));
        return res.end(JSON.stringify({ ok: true, url: `ws://127.0.0.1:${wss.address().port}/` }));
      }
      res.end(JSON.stringify({ ok: false, error: "unknown_method" }));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.SPECTERM_SLACK_API_URL = `http://127.0.0.1:${server.address().port}/api`;
  return {
    opened,
    sockets,
    close: () => Promise.all([new Promise((r) => server.close(r)), new Promise((r) => wss.close(r))]),
  };
}

const waitFor = async (pred, ms = 3000) => {
  const end = Date.now() + ms;
  while (!pred()) {
    if (Date.now() > end) throw new Error("timed out");
    await new Promise((r) => setTimeout(r, 10));
  }
};

test("Socket Mode: acknowledges each envelope, hands on its event, and moves socket when Slack says so", async () => {
  const acks = [];
  const fake = await fakeSlack((ws, n) => {
    ws.on("message", (m) => acks.push({ n, ...JSON.parse(String(m)) }));
    ws.send(JSON.stringify({ type: "hello" }));
    if (n === 1) {
      ws.send(JSON.stringify({ type: "events_api", envelope_id: "e1", payload: { event: { type: "message", text: "a" } } }));
      ws.send(JSON.stringify({ type: "disconnect", reason: "refresh_requested" }));
    } else {
      ws.send(JSON.stringify({ type: "events_api", envelope_id: "e2", payload: { event: { type: "message", text: "b" } } }));
    }
  });
  const events = [];
  const statuses = [];
  const client = new SocketClient("xapp-good", (e) => events.push(e.text), (s) => statuses.push(s.state));
  client.start();
  try {
    await waitFor(() => events.length === 2);
    assert.deepEqual(events, ["a", "b"]);
    await waitFor(() => acks.length === 2);
    assert.deepEqual(acks, [{ n: 1, envelope_id: "e1" }, { n: 2, envelope_id: "e2" }]);
    assert.equal(fake.opened.filter((o) => o.path === "/api/apps.connections.open").length, 2);
    assert.equal(statuses.at(-1), "connected");
  } finally {
    client.close();
    await fake.close();
  }
});

test("Socket Mode: reconnects after the socket drops, and close() stops for good", async () => {
  const fake = await fakeSlack((ws, n) => {
    ws.send(JSON.stringify({ type: "hello" }));
    if (n === 1) setTimeout(() => ws.terminate(), 20);
  });
  const statuses = [];
  const client = new SocketClient("xapp-good", () => {}, (s) => statuses.push(s.state));
  client.start();
  try {
    await waitFor(() => fake.sockets.length === 2, 4000);
    await waitFor(() => statuses.at(-1) === "connected");
    assert.ok(statuses.includes("error"));
    client.close();
    await waitFor(() => fake.sockets.every((s) => s.readyState === 3));
    // Past the first backoff step: nothing reopened.
    await new Promise((r) => setTimeout(r, 1200));
    assert.equal(fake.sockets.length, 2);
  } finally {
    client.close();
    await fake.close();
  }
});

test("Socket Mode: a refused app token is reported, not retried fast", async () => {
  const fake = await fakeSlack(() => {});
  const statuses = [];
  const client = new SocketClient("xapp-bad", () => {}, (s) => statuses.push(s));
  client.start();
  try {
    await waitFor(() => statuses.some((s) => s.state === "error"));
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(fake.opened.length, 1);
    assert.match(statuses.at(-1).message, /refused a token/);
  } finally {
    client.close();
    await fake.close();
  }
});

test("call(): Slack's error code surfaces, a 429 carries its wait", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/api/slow") return res.writeHead(429, { "retry-after": "7" }).end();
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(req.headers.authorization === "Bearer xoxp-1" ? { ok: true, user_id: "U1" } : { ok: false, error: "invalid_auth" }));
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  process.env.SPECTERM_SLACK_API_URL = `http://127.0.0.1:${server.address().port}/api`;
  try {
    assert.equal((await call("auth.test", "xoxp-1")).user_id, "U1");
    await assert.rejects(call("auth.test", "xoxp-2"), { code: "invalid_auth" });
    await assert.rejects(call("slow", "xoxp-1"), { code: "ratelimited", retryAfter: 7 });
  } finally {
    await new Promise((r) => server.close(r));
  }
});
