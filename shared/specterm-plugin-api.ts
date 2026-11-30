// The parts of Specterm's plugin API (1.5) these plugins use, copied from
// specterm (src/components/PluginView.tsx, electron/plugin-host.cjs). Types
// only: nothing here ends up in a build. See specterm's
// docs/plugin-architecture.md for the full reference.

export interface PluginStorage {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
  onChange(cb: (key: string, value: unknown) => void): () => void;
}

/** What a panel module's `mount(element, api)` is given. */
export interface PluginPanelApi {
  apiVersion: string;
  pluginId: string;
  viewId: string;
  invoke(method: string, ...args: unknown[]): Promise<unknown>;
  on(event: string, cb: (payload: unknown) => void): () => void;
  close(): void;
  onReveal(cb: (payload: unknown) => void): () => void;
  renderMarkdown(source: string): string;
  platform: "darwin" | "win32" | "linux";
  openExternal(url: string): void;
  onActiveCwd(cb: (cwd: string | null) => void): () => void;
  openFile(path: string, mode?: "tab" | "split"): void;
  storage: PluginStorage;
  onActiveFile(cb: (path: string | null) => void): () => void;
  showView(viewId: string): void;
  /** A new terminal tab with the one-line `command` typed at its prompt;
   *  `run` also presses Enter (1.4). `placement: "split"` opens it beside the
   *  active pane instead (1.5). */
  openTerminal?(opts: { command: string; cwd?: string; run?: boolean; placement?: "tab" | "split" }): void;
  /** (1.4) */
  copyText?(text: string): Promise<void>;
  /** Claude Code on `prompt`, where the user chose (or `placement`). `context`
   *  is any text, put in a file only the user can read that the prompt names;
   *  the prompt itself must be shell-safe (see shared/ask-claude.ts), or this
   *  resolves false with nothing opened (1.5). */
  askClaude?(opts: { prompt: string; context?: string; cwd?: string; placement?: "tab" | "split" }): Promise<boolean>;
}

/** What a host module's `activate(ctx)` is given. */
export interface PluginHostContext {
  id: string;
  storagePath: string;
  handle(method: string, fn: (...args: any[]) => unknown): { dispose(): void };
  emit(event: string, payload?: unknown): void;
  setBadge(value: number | "dot" | null): void;
  /** A heads-up under the tab-bar button, in every window where the view
   *  isn't open (1.1). Clicking it opens the view and hands `payload` to
   *  the panel's onReveal. */
  toast(toast: { title: string; tag?: string; body?: string; more?: number; payload?: unknown }): void;
  openExternal(url: string): void;
  setInterval(fn: () => void, ms: number): unknown;
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
  onDispose(fn: () => void): void;
}

/** What a renderer module's `activate(api)` is given (1.3). Loaded in every
 *  window once its first terminal has rendered, before any view is open. */
export interface PluginRendererApi {
  apiVersion: string;
  pluginId: string;
  invoke(method: string, ...args: unknown[]): Promise<unknown>;
  on(event: string, cb: (payload: unknown) => void): () => void;
  storage: PluginStorage;
  showView(viewId: string): void;
  openFile(path: string, mode?: "tab" | "split"): void;
  commands: { register(name: string, fn: () => void): () => void };
}
