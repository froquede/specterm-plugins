// "Ask Claude" from a plugin panel: Claude Code running on a prompt.
//
// Two ways, by what the host has:
//
//   - api.askClaude (Specterm's plugin API 1.5): the host opens Claude where
//     the user chose (beside the pane in use, or a new tab) and takes a
//     `context` of any text, which it writes to a file only the user can read
//     and names in the prompt. The alert's full text goes there.
//   - api.openTerminal (1.4): a new tab with `claude "<prompt>"` typed and run.
//     There is no file, so only the prompt reaches Claude, and anything else
//     is left for Claude to read from the source itself.
//
// Either way the prompt goes on a shell command line inside double quotes, so
// only text that the shell reads literally there may go in it: a check's
// name or a problem's text belongs in `context`, never in the prompt.

import type { PluginPanelApi } from "./specterm-plugin-api.ts";

/** Characters the shell takes literally inside double quotes, and nothing
 *  that could end the quotes or start an expansion. */
const SAFE = /^[A-Za-z0-9 _.,:;/()\[\]=?#&%@+-]*$/;

export function shellSafe(text: string): boolean {
  return SAFE.test(text);
}

/** The command line, or null when the prompt has a character the shell
 *  could read as something else. */
export function claudeCommand(prompt: string): string | null {
  const p = prompt.replace(/\s+/g, " ").trim();
  return p && shellSafe(p) ? `claude "${p}"` : null;
}

export interface AskRequest {
  prompt: string;
  /** Any text: sent along where the host takes it, dropped where it can't. */
  context?: string;
  cwd?: string;
}

/** Whether this host can ask Claude at all, and this prompt can be asked:
 *  what decides if a menu offers the item. */
export function canAskClaude(api: PluginPanelApi, prompt: string): boolean {
  if (claudeCommand(prompt) === null) return false;
  return typeof api.askClaude === "function" || typeof api.openTerminal === "function";
}

/** Ask Claude through the host's askClaude when it has one, else through
 *  openTerminal. Resolves whether a terminal was opened. */
export async function askClaude(api: PluginPanelApi, req: AskRequest): Promise<boolean> {
  if (typeof api.askClaude === "function") {
    return api.askClaude({ prompt: req.prompt, context: req.context, cwd: req.cwd });
  }
  const command = claudeCommand(req.prompt);
  if (!command || typeof api.openTerminal !== "function") return false;
  api.openTerminal({ command, cwd: req.cwd, run: true });
  return true;
}
