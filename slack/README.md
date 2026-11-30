# Slack

Tells you when someone in Slack wants you, without bringing the chat into
the terminal: a count on the tab-bar button while anything is unseen, and a
toast when it comes in. Reading and answering stay in Slack.

- *Toggle Slack mentions*: `⌘⇧K` on macOS, `Ctrl+Alt+K` on Linux and Windows
  (rebindable in *Settings → Keybindings*), or the tab-bar button.
- Needs a Slack app of your own (see [Setting it up](#setting-it-up)): its
  user OAuth token and its app-level token go in the panel.

## What alerts

A message from someone else that is:

- a DM or a group DM;
- a mention of you, or of a user group you are in;
- a reply in a thread you started or posted in (*Replies in threads I'm in*,
  on by default);
- `@here`, `@channel` or `@everyone` (off by default).

Joins, topic changes and edits never alert. **Never alert in** takes channel
names, one per line, `*` matching anything (`alerts-*`). DMs can't be muted.

## What makes it go away

- You answer in that conversation: at the top of it, or in the thread for a
  thread reply or for a mention you reply to in its thread.
- You react to the message.
- You read past it in Slack. The plugin checks your read marker once a
  minute, only in the conversations with something unseen. Slack's API doesn't
  expose read markers inside threads, so a thread reply goes away when you
  answer, react or dismiss it.
- The message is deleted.
- You dismiss it here: one message, a conversation, or everything.
- A week passes.

## The right-click menu

Right-click (or `Shift+F10`) a conversation or a message:

- **Ask Claude about it** opens Claude Code in the directory of the pane in
  use, asking it to say who wants what and wait without posting. On Specterm
  0.39 or later it opens where *Settings → Sessions → Ask Claude opens in*
  says (beside the pane by default), and the messages' text goes along in a
  file only you can read, so Claude has them even without Slack tools of its
  own. The prompt itself holds only the messages' links, so nothing anyone
  wrote ends up on a command line; with a Slack connection (the claude.ai
  Slack connector, for one) Claude also reads the thread around them. On an
  older Specterm it opens a terminal tab with the prompt alone, and Claude
  needs that Slack connection to see the messages.
- **Open in Slack**: the message's link, which the browser hands to the
  desktop app. Double-clicking does it too.
- **Dismiss**, **Copy text**, **Copy link**.

## Setting it up

1. At <https://api.slack.com/apps>, *Create New App → From a manifest*, pick
   the workspace, and paste:

   ```json
   {
     "display_information": { "name": "Specterm" },
     "oauth_config": {
       "scopes": {
         "user": [
           "channels:history", "groups:history", "im:history", "mpim:history",
           "channels:read", "groups:read", "im:read", "mpim:read",
           "users:read", "usergroups:read", "reactions:read"
         ]
       }
     },
     "settings": {
       "event_subscriptions": {
         "user_events": [
           "message.channels", "message.groups", "message.im", "message.mpim",
           "reaction_added"
         ]
       },
       "socket_mode_enabled": true,
       "org_deploy_enabled": false,
       "token_rotation_enabled": false
     }
   }
   ```

2. *Basic Information → App-Level Tokens → Generate Token and Scopes*, scope
   `connections:write`. That is the **app-level token** (`xapp-…`).
3. *Install App → Install to Workspace*. The **User OAuth Token**
   (`xoxp-…`) is on that page afterwards. Your workspace may need an admin to
   approve the app first.
4. Paste both in the panel and save. The status line says *Listening as
   <you>* once it is connected.

The app reads only: nothing in it can post, react or mark anything read.
`usergroups:read` is optional (without it, group mentions don't alert), and
free workspaces have no user groups anyway.

## How it works

The host module (`host.cjs`) starts with Specterm (`"activation": "startup"`)
and opens a [Socket Mode](https://api.slack.com/apis/socket-mode) connection
with the app-level token, so Slack pushes events to it and nothing needs a
public address. Each event is acknowledged as it arrives. The connection is
pinged every 30 s, reopened when Slack asks for a refresh or when it drops
(1 s, then backing off to a minute), and a refused token is reported in the
panel instead of retried fast.

Names of people and channels are looked up only for messages that alert, and
kept for the session.

Events only arrive while Specterm runs: what was said while it was closed is
not caught up on.

It keeps two files in `<Specterm data folder>/plugin-data/slack/` (on Linux,
`~/.config/specterm/plugin-data/slack/`):

- `config.json`, the settings, readable only by you. The panel never reads the
  tokens back once they are saved.
- `state.json`, what is unseen, so a restart keeps it without a repeat toast.

A toast shows in every window where the panel isn't open. Messages that come
in within 1.5 s of each other share one, the rest counted on it. Clicking it
opens the panel on that conversation.

## Tests

```
npm test                                   # the rules, settings and Socket Mode client
npm run build:slack && xvfb-run -a npm run e2e:slack
```

The e2e runs a real Specterm against a fake Slack on localhost (Web API and
Socket Mode). It needs a built Specterm checkout at `SPECTERM_DIR`, by default
`../specterm` next to this repo.
