/** File names are relative to the theme root and use forward slashes. */
export type ThemeFileMap = Record<string, Uint8Array>;
export type ThemeFiles = Record<string, Uint8Array | string>;
export type ThemeConfigValue = string | number | boolean;
export type QmlVersion = "auto" | "6.8" | "6" | "2.15" | "2.12" | "2.0" | (string & {});
export type QmlScaleMode = "auto" | "fit" | "none";

export interface RenderThemeOptions {
  entryFile?: string;
  qmlVersion?: QmlVersion;
  scaleMode?: QmlScaleMode;
}

export interface SddmUser {
  name: string;
  realName?: string;
  homeDir?: string;
  icon?: string;
  uid?: number;
  needsPassword?: boolean;
}

export interface SddmSession {
  name: string;
  file?: string;
  type?: string;
  exec?: string;
  comment?: string;
}

export interface SddmMockConfig {
  hostName?: string;
  canPowerOff?: boolean;
  canReboot?: boolean;
  canSuspend?: boolean;
  canHibernate?: boolean;
  canHybridSleep?: boolean;
  canSwitchUser?: boolean;
  loginSucceeds?: boolean;
  users?: readonly SddmUser[];
  sessions?: readonly SddmSession[];
  lastUserIndex?: number;
  lastSessionIndex?: number;
  /** Values here override the theme's INI files. */
  config?: Record<string, ThemeConfigValue>;
}

export interface QmlViewerOptions {
  container: HTMLElement;
  /**
   * Directory URL containing qtloader.js, qml_engine.js and qml_engine.wasm.
   * Defaults to the URL injected by `qmlbox/vite` or `qmlbox/next`, or the jsDelivr CDN for this package version.
   */
  wasmBaseUrl?: string;
  sddmConfig?: SddmMockConfig;
  /** Target QML version for standard Qt imports ("auto" preserves source imports). */
  qmlVersion?: QmlVersion;
  /** Responsive viewport scaling for themes in smaller containers ("auto" scales SDDM themes, "fit" always scales, "none" disables scaling). Defaults to "auto". */
  scaleMode?: QmlScaleMode;
  /** Positive upper bound for the viewer's device pixel ratio. Defaults to 2. */
  maxPixelRatio?: number;
  /** Whether to forward non-fatal QML runtime warnings to `onError`. Defaults to true. */
  showWarnings?: boolean;
  onProgress?: (percent: number) => void;
  onError?: (msg: string) => void;
}

export interface GitHubRepoOptions {
  /** Use this when a /tree/ URL has an ambiguous branch name, or to override the default branch. */
  ref?: string;
  subdirectory?: string;
  /** Optional GitHub API token supplied by the caller. */
  token?: string;
  /** Download every repository file upfront instead of deferring unreferenced large media. Defaults to false. */
  preloadAll?: boolean;
  signal?: AbortSignal;
}
