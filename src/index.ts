import { getLazyAssets, loadReferencedLazyAssets, setLazyAssets } from "./lazyFiles";
import { fromCodeString, normalizePath } from "./loaders";
import { MediaBridge, MEDIA_FS_DIR, prepareBrowserMediaFiles } from "./mediaBridge";
import { FALLBACK_QML_SHIMS } from "./qmlShims";
import { normalizeQmlVersion, SUPPORTED_QML_VERSIONS, transformQmlImports } from "./qmlVersion";
import { resolveTheme } from "./sddmParser";
import type { QmlScaleMode, QmlVersion, QmlViewerOptions, RenderThemeOptions, SddmMockConfig, ThemeFiles } from "./types";
import { loadWasmRuntime, mountFrameLoader } from "./wasmLoader";
import type { EmscriptenModule } from "./wasmLoader";

export { fromCodeString, fromSingleFile, fromFolderInput, fromZipFile, fromGitHubRepo } from "./loaders";
export { parseIni, parseThemeConfig } from "./sddmParser";
export { SUPPORTED_QML_VERSIONS, transformQmlImports } from "./qmlVersion";
export type { IniFile } from "./sddmParser";
export type * from "./types";

const decoder = new TextDecoder();
const encoder = new TextEncoder();
const DEFAULT_US_FLAG_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAABgAAAAQCAYAAAAMJL+VAAAARElEQVR42mPQCZr3nxh8xsKJLMwA0gwChGiKLCAG//j1hyxMtA8osmA0DgY2Dsj1OtFBRHMLyPU60UFEcwtG42DA4wAAfkR78ZM7yjEAAAAASUVORK5CYII="),
  (ch) => ch.charCodeAt(0),
);
const DEFAULT_FACE_ICON_PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAm0lEQVR42u3XsQ2AMAxE0ezEBAzB/hIVJRtACxKQs+8syyJIafmvCCZprdIzzcuBrJRoCIaNUwhV3IVQx00I5EXrtj8uGsHEaYQiTiH+DUB3sRJwQwyAZZio4m4AO4gkAPloHoASmxD9BOXT0BpGIdC/gI1/IboAVfwN0T0TRAK6pyJ1/IqAzoVRANPJODWuRlC3o9S4F1Pqxn0CXftZjBHJojEAAAAASUVORK5CYII="),
  (ch) => ch.charCodeAt(0),
);
const COMMON_SDDM_FLAG_CODES = [
  "us", "en", "gb", "uk", "de", "fr", "es", "it", "jp", "cn", "kr",
  "ru", "br", "pt", "pl", "nl", "se", "no", "dk", "fi", "ca", "ch", "au", "in",
] as const;

function seedSystemSddmAssets(fs: EmscriptenModule["FS"], config?: SddmMockConfig): void {
  fs.mkdirTree("/usr/share/sddm/flags");
  for (const code of COMMON_SDDM_FLAG_CODES) {
    fs.writeFile(`/usr/share/sddm/flags/${code}.png`, DEFAULT_US_FLAG_PNG);
  }
  fs.mkdirTree("/usr/share/sddm/faces");
  fs.writeFile("/usr/share/sddm/faces/.face.icon", DEFAULT_FACE_ICON_PNG);
  fs.writeFile("/usr/share/sddm/faces/root.face.icon", DEFAULT_FACE_ICON_PNG);
  for (const user of config?.users ?? []) {
    if (!user.name) continue;
    fs.writeFile(`/usr/share/sddm/faces/${user.name}.face.icon`, DEFAULT_FACE_ICON_PNG);
    const homeDir = user.homeDir || `/home/${user.name}`;
    fs.mkdirTree(homeDir);
    fs.writeFile(`${homeDir}/.face.icon`, DEFAULT_FACE_ICON_PNG);
  }
}

function resolveDefaultWasmBaseUrl(): string {
  const viteBase = (globalThis as { __QMLBOX_WASM_BASE_URL__?: string }).__QMLBOX_WASM_BASE_URL__;
  if (viteBase) return viteBase;

  try {
    if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_QMLBOX_WASM_BASE_URL) {
      return process.env.NEXT_PUBLIC_QMLBOX_WASM_BASE_URL;
    }
  } catch {
    // Ignore environments without process.
  }

  const version = typeof __QMLBOX_VERSION__ !== "undefined" ? __QMLBOX_VERSION__ : "0.1.1";
  return `https://cdn.jsdelivr.net/npm/qmlbox@${version}/wasm/`;
}

const workspace = "/workspace";
const defaults: SddmMockConfig = {
  hostName: "qml-preview",
  canPowerOff: true,
  canReboot: true,
  canSuspend: true,
  canHibernate: false,
  canHybridSleep: false,
  canSwitchUser: false,
  loginSucceeds: false,
  users: [{ name: "demo", realName: "Demo User", homeDir: "/home/demo", uid: 1000 }],
  sessions: [
    { name: "Wayland", file: "wayland.desktop", type: "wayland" },
    { name: "X11", file: "x11.desktop", type: "x11" },
  ],
};

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function prepareFiles(files: ThemeFiles): { files: ThemeFiles; directories: Set<string> } {
  const normalized = Object.create(null) as ThemeFiles;
  const directories = new Set<string>();
  for (const [name, data] of Object.entries(files)) {
    const path = normalizePath(name);
    if (Object.hasOwn(normalized, path)) throw new Error(`Duplicate theme file: ${path}`);
    normalized[path] = data;
    for (let slash = path.indexOf("/"); slash >= 0; slash = path.indexOf("/", slash + 1)) {
      directories.add(path.slice(0, slash));
    }
  }

  for (const directory of directories) {
    if (Object.hasOwn(normalized, directory)) throw new Error(`A theme path is both a file and a directory: ${directory}`);
  }
  const lazy = getLazyAssets(files);
  if (lazy) setLazyAssets(normalized, lazy);
  return { files: normalized, directories };
}

export class QmlViewer {
  private readonly maxPixelRatio: number;
  private readonly document: Document;
  private frame?: HTMLIFrameElement;
  private loaderEl?: HTMLElement;
  private loadingCount = 0;
  private runtime?: EmscriptenModule;
  private initializing?: Promise<void>;
  private controller?: AbortController;
  private observer?: IntersectionObserver;
  private resizeObserver?: ResizeObserver;
  private sddmConfig?: SddmMockConfig;
  private themeConfig?: Record<string, string>;
  private isSddmTheme = false;
  private qmlVersion: QmlVersion;
  private scaleMode: QmlScaleMode;
  private showWarnings: boolean;
  private readonly mediaBridge = new MediaBridge();
  private generation = 0;
  private destroyed = false;
  private inViewport = true;

  constructor(private readonly options: QmlViewerOptions) {
    this.document = options.container.ownerDocument;
    this.sddmConfig = options.sddmConfig;
    this.qmlVersion = normalizeQmlVersion(options.qmlVersion);
    this.scaleMode = options.scaleMode ?? "auto";
    this.showWarnings = options.showWarnings ?? true;
    this.maxPixelRatio = options.maxPixelRatio ?? 2;
    if (!Number.isFinite(this.maxPixelRatio) || this.maxPixelRatio <= 0) {
      throw new RangeError("maxPixelRatio must be a positive finite number.");
    }
  }

  init(): Promise<void> {
    if (this.destroyed) return Promise.reject(new Error("This QmlViewer has been destroyed."));
    return this.initializing ??= this.start();
  }

  private async start(): Promise<void> {
    // Let init() assign initializing before a synchronous startup failure can reset it.
    await Promise.resolve();
    if (this.destroyed) throw new Error("This QmlViewer has been destroyed.");

    const { container, wasmBaseUrl = resolveDefaultWasmBaseUrl() } = this.options;
    const controller = this.controller = new AbortController();
    const frame = this.frame = this.document.createElement("iframe");
    frame.title = "Interactive QML preview";
    Object.assign(frame.style, { display: "block", width: "100%", height: "100%", border: "0" });

    try {
      container.append(frame);
      this.beginLoading();
      this.document.addEventListener("visibilitychange", this.syncVisibility);
      const Observer = this.document.defaultView?.IntersectionObserver;
      if (Observer) {
        this.observer = new Observer(([entry]) => {
          if (entry) this.inViewport = entry.isIntersecting && entry.intersectionRatio > 0;
          this.syncVisibility();
        });
        this.observer.observe(frame);
      }

      const ResizeObs = this.document.defaultView?.ResizeObserver;
      if (ResizeObs) {
        let lastWidth = -1;
        let lastHeight = -1;
        this.resizeObserver = new ResizeObs(([entry]) => {
          const width = Math.round(entry?.contentRect.width ?? frame.clientWidth);
          const height = Math.round(entry?.contentRect.height ?? frame.clientHeight);
          if (width === lastWidth && height === lastHeight) return;
          lastWidth = width;
          lastHeight = height;
          const win = frame.contentWindow;
          if (win) {
            const EventCtor = (win as unknown as { Event?: typeof Event }).Event ?? Event;
            win.requestAnimationFrame(() => win.dispatchEvent(new EventCtor("resize")));
          }
        });
        this.resizeObserver.observe(frame);
      }

      const runtime = await loadWasmRuntime(
        frame,
        wasmBaseUrl,
        this.maxPixelRatio,
        controller.signal,
        (percent) => this.options.onProgress?.(percent),
        this.reportError,
        (line) => this.mediaBridge.handleConsoleLine(line),
        this.reportWarning,
      );
      if (controller.signal.aborted) {
        runtime.shutdown();
        controller.signal.throwIfAborted();
      }
      this.runtime = runtime;
      this.mediaBridge.attach(runtime);
      runtime.FS.mkdirTree(workspace);
      seedSystemSddmAssets(runtime.FS, this.sddmConfig);
      runtime.updateSddmConfig(this.mockJson());
      this.syncVisibility();
      this.options.onProgress?.(100);
    } catch (error) {
      this.stop();
      if (!this.destroyed) this.reportError(messageOf(error));
      throw error;
    } finally {
      this.endLoading();
    }
  }

  async renderThemeFiles(input: ThemeFiles, entryOrOptions?: string | RenderThemeOptions): Promise<void> {
    const options = typeof entryOrOptions === "string" ? { entryFile: entryOrOptions } : (entryOrOptions ?? {});
    let targetVersion: QmlVersion;
    let prepared: ReturnType<typeof prepareFiles>;
    let theme: ReturnType<typeof resolveTheme>;
    try {
      targetVersion = normalizeQmlVersion(options.qmlVersion ?? this.qmlVersion);
      prepared = prepareFiles(input);
      theme = resolveTheme(prepared.files, options.entryFile);
    } catch (error) {
      this.reportError(messageOf(error));
      throw error;
    }

    this.beginLoading();
    try {
      await this.init();
      const lazyAssets = getLazyAssets(prepared.files);
      if (lazyAssets?.size) {
        await loadReferencedLazyAssets(prepared.files, theme.config, this.sddmConfig?.config);
      }
      const mediaFiles = await prepareBrowserMediaFiles(prepared.files);
      const runtime = this.runtime;
      if (!runtime) throw new Error("This QmlViewer has been destroyed.");

      // Give relative assets a fresh URL so Qt's image cache cannot return an old file.
      const root = `${workspace}/theme-${++this.generation}`;
      const importRoot = theme.root ? `${root}/${theme.root.slice(0, -1)}` : root;
      const scaleMode = options.scaleMode ?? this.scaleMode;
      this.isSddmTheme = theme.isSddmTheme;
      try {
        const config = this.mockJson(theme.config, scaleMode);
        if (!runtime.clearWorkspace()) throw new Error("Could not clear the Qt workspace.");
        this.mediaBridge.setThemeContext(importRoot, mediaFiles, lazyAssets);
        runtime.FS.mkdirTree(root);
        for (const dir of prepared.directories) runtime.FS.mkdirTree(`${root}/${dir}`);
        for (const [path, data] of Object.entries(mediaFiles)) {
          const slash = path.lastIndexOf("/");
          if (slash > 0) {
            const dir = path.slice(0, slash);
            if (!prepared.directories.has(dir)) {
              runtime.FS.mkdirTree(`${root}/${dir}`);
              prepared.directories.add(dir);
            }
          }
          const content = /\.qml$/i.test(path)
            ? encoder.encode(transformQmlImports(typeof data === "string" ? data : decoder.decode(data), targetVersion))
            : data;
          runtime.FS.writeFile(`${root}/${path}`, content);
        }
        const shimDirs = new Set<string>();
        for (const [shimPath, shimSource] of Object.entries(FALLBACK_QML_SHIMS)) {
          if (Object.hasOwn(mediaFiles, `${theme.root}${shimPath}`)) continue;
          const slash = shimPath.lastIndexOf("/");
          if (slash > 0) {
            const dir = `${importRoot}/${shimPath.slice(0, slash)}`;
            if (!shimDirs.has(dir)) {
              runtime.FS.mkdirTree(dir);
              shimDirs.add(dir);
            }
          }
          runtime.FS.writeFile(`${importRoot}/${shimPath}`, shimSource);
        }
        runtime.updateSddmConfig(config);
        this.themeConfig = theme.config;
      } catch (error) {
        this.mediaBridge.reset();
        runtime.clearWorkspace();
        this.reportError(messageOf(error));
        throw error;
      }

      const importDirectory = importRoot;
      const error = runtime.loadMainQml(`${root}/${theme.entryFile}`, importDirectory);
      if (error) {
        if (!this.showWarnings) this.reportError(error);
        throw new Error(error);
      }
    } finally {
      this.endLoading();
    }
  }

  renderCode(qmlSource: string, qmlVersion?: QmlVersion): Promise<void> {
    return this.renderThemeFiles(fromCodeString(qmlSource), { entryFile: "Main.qml", qmlVersion });
  }

  /** Return the active default QML target version used when rendering. */
  getQmlVersion(): QmlVersion {
    return this.qmlVersion;
  }

  /** Set the default QML target version for subsequent renders. */
  setQmlVersion(version: QmlVersion): void {
    if (this.destroyed) throw new Error("This QmlViewer has been destroyed.");
    this.qmlVersion = normalizeQmlVersion(version);
  }

  /** Return whether non-fatal QML runtime warnings are forwarded to `onError`. */
  getShowWarnings(): boolean {
    return this.showWarnings;
  }

  /** Show or hide non-fatal QML runtime warnings passed to `onError`. */
  setShowWarnings(show: boolean): void {
    if (this.destroyed) throw new Error("This QmlViewer has been destroyed.");
    this.showWarnings = show;
  }

  /** Return the active responsive viewport scaling mode. */
  getScaleMode(): QmlScaleMode {
    return this.scaleMode;
  }

  /** Set the responsive viewport scaling mode for the current and subsequent previews. */
  setScaleMode(mode: QmlScaleMode): void {
    if (this.destroyed) throw new Error("This QmlViewer has been destroyed.");
    this.scaleMode = mode;
    this.runtime?.updateSddmConfig(this.mockJson(this.themeConfig, mode));
  }

  /** Update the mock environment used by the current and subsequent previews. */
  setSddmConfig(config: SddmMockConfig): void {
    if (this.destroyed) throw new Error("This QmlViewer has been destroyed.");
    this.sddmConfig = config;
    if (this.runtime) {
      seedSystemSddmAssets(this.runtime.FS, config);
      this.runtime.updateSddmConfig(this.mockJson(this.themeConfig));
    }
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
  }

  private mockJson(themeConfig?: Record<string, string>, scaleModeOverride?: QmlScaleMode): string {
    const mock = { ...defaults, ...this.sddmConfig };
    return JSON.stringify({
      ...mock,
      isSddmTheme: this.isSddmTheme,
      scaleMode: scaleModeOverride ?? this.scaleMode,
      config: { ...themeConfig, ...mock.config },
    });
  }

  private readonly syncVisibility = (): void => {
    const enabled = this.inViewport && this.document.visibilityState !== "hidden";
    this.runtime?.setRenderingEnabled(enabled);
    this.mediaBridge.setRenderingEnabled(enabled);
  };

  private readonly reportWarning = (message: string): void => {
    if (!this.showWarnings) return;
    this.reportError(message);
  };

  private readonly reportError = (message: string): void => {
    if (this.destroyed || message.includes(MEDIA_FS_DIR)) return;
    try {
      this.options.onError?.(message);
    } catch (error) {
      console.error("QmlViewer onError callback failed", error);
    }
  };

  private beginLoading(): void {
    this.loadingCount++;
    const doc = this.frame?.contentDocument;
    if (doc) {
      if (!this.loaderEl && doc.body) {
        this.loaderEl = mountFrameLoader(doc);
      }
      if (this.loaderEl) this.loaderEl.hidden = false;
    }
    this.frame?.setAttribute("aria-busy", "true");
  }

  private endLoading(): void {
    this.loadingCount = Math.max(0, this.loadingCount - 1);
    if (this.loadingCount === 0) {
      if (this.loaderEl) this.loaderEl.hidden = true;
      this.frame?.removeAttribute("aria-busy");
    }
  }

  private stop(): void {
    this.mediaBridge.reset();
    this.controller?.abort();
    this.observer?.disconnect();
    this.resizeObserver?.disconnect();
    this.document.removeEventListener("visibilitychange", this.syncVisibility);
    try {
      this.runtime?.shutdown();
    } catch (error) {
      // The browser still releases the frame if a crashed runtime cannot shut down.
      this.reportError(messageOf(error));
    } finally {
      this.frame?.remove();
      this.frame = undefined;
      this.loaderEl = undefined;
      this.loadingCount = 0;
      this.runtime = undefined;
      this.initializing = undefined;
      this.controller = undefined;
      this.observer = undefined;
      this.resizeObserver = undefined;
      this.inViewport = true;
    }
  }
}
