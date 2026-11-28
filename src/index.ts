import { fromCodeString, normalizePath } from "./loaders";
import { FALLBACK_QML_SHIMS } from "./qmlShims";
import { normalizeQmlVersion, SUPPORTED_QML_VERSIONS, transformQmlImports } from "./qmlVersion";
import { resolveTheme } from "./sddmParser";
import type { QmlVersion, QmlViewerOptions, RenderThemeOptions, SddmMockConfig, ThemeFiles } from "./types";
import { loadWasmRuntime } from "./wasmLoader";
import type { EmscriptenModule } from "./wasmLoader";

export { fromCodeString, fromSingleFile, fromFolderInput, fromZipFile, fromGitHubRepo } from "./loaders";
export { parseIni, parseThemeConfig } from "./sddmParser";
export { SUPPORTED_QML_VERSIONS, transformQmlImports } from "./qmlVersion";
export type { IniFile } from "./sddmParser";
export type * from "./types";

const decoder = new TextDecoder();
const encoder = new TextEncoder();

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
  return { files: normalized, directories };
}

export class QmlViewer {
  private readonly maxPixelRatio: number;
  private readonly document: Document;
  private frame?: HTMLIFrameElement;
  private runtime?: EmscriptenModule;
  private initializing?: Promise<void>;
  private controller?: AbortController;
  private observer?: IntersectionObserver;
  private sddmConfig?: SddmMockConfig;
  private themeConfig?: Record<string, string>;
  private qmlVersion: QmlVersion;
  private generation = 0;
  private destroyed = false;
  private inViewport = true;

  constructor(private readonly options: QmlViewerOptions) {
    this.document = options.container.ownerDocument;
    this.sddmConfig = options.sddmConfig;
    this.qmlVersion = normalizeQmlVersion(options.qmlVersion);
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

    const { container, wasmBaseUrl = "./wasm/" } = this.options;
    const controller = this.controller = new AbortController();
    const frame = this.frame = this.document.createElement("iframe");
    frame.title = "Interactive QML preview";
    Object.assign(frame.style, { display: "block", width: "100%", height: "100%", border: "0" });

    try {
      container.append(frame);
      this.document.addEventListener("visibilitychange", this.syncVisibility);
      const Observer = this.document.defaultView?.IntersectionObserver;
      if (Observer) {
        this.observer = new Observer(([entry]) => {
          if (entry) this.inViewport = entry.isIntersecting && entry.intersectionRatio > 0;
          this.syncVisibility();
        });
        this.observer.observe(frame);
      }

      const runtime = await loadWasmRuntime(
        frame,
        wasmBaseUrl,
        this.maxPixelRatio,
        controller.signal,
        (percent) => this.options.onProgress?.(percent),
        this.reportError,
      );
      if (controller.signal.aborted) {
        runtime.shutdown();
        controller.signal.throwIfAborted();
      }
      this.runtime = runtime;
      runtime.FS.mkdirTree(workspace);
      runtime.updateSddmConfig(this.mockJson());
      this.syncVisibility();
      this.options.onProgress?.(100);
    } catch (error) {
      this.stop();
      if (!this.destroyed) this.reportError(messageOf(error));
      throw error;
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

    await this.init();
    const runtime = this.runtime;
    if (!runtime) throw new Error("This QmlViewer has been destroyed.");

    // Give relative assets a fresh URL so Qt's image cache cannot return an old file.
    const root = `${workspace}/theme-${++this.generation}`;
    try {
      const config = this.mockJson(theme.config);
      if (!runtime.clearWorkspace()) throw new Error("Could not clear the Qt workspace.");
      runtime.FS.mkdirTree(root);
      for (const dir of prepared.directories) runtime.FS.mkdirTree(`${root}/${dir}`);
      for (const [path, data] of Object.entries(prepared.files)) {
        const content = targetVersion !== "auto" && /\.qml$/i.test(path)
          ? encoder.encode(transformQmlImports(typeof data === "string" ? data : decoder.decode(data), targetVersion))
          : data;
        runtime.FS.writeFile(`${root}/${path}`, content);
      }
      const importRoot = theme.root ? `${root}/${theme.root.slice(0, -1)}` : root;
      const shimDirs = new Set<string>();
      for (const [shimPath, shimSource] of Object.entries(FALLBACK_QML_SHIMS)) {
        if (Object.hasOwn(prepared.files, `${theme.root}${shimPath}`)) continue;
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
      runtime.clearWorkspace();
      this.reportError(messageOf(error));
      throw error;
    }

    const importDirectory = theme.root ? `${root}/${theme.root.slice(0, -1)}` : root;
    const error = runtime.loadMainQml(`${root}/${theme.entryFile}`, importDirectory);
    if (error) throw new Error(error);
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

  /** Update the mock environment used by the current and subsequent previews. */
  setSddmConfig(config: SddmMockConfig): void {
    if (this.destroyed) throw new Error("This QmlViewer has been destroyed.");
    this.sddmConfig = config;
    this.runtime?.updateSddmConfig(this.mockJson(this.themeConfig));
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
  }

  private mockJson(themeConfig?: Record<string, string>): string {
    const mock = { ...defaults, ...this.sddmConfig };
    return JSON.stringify({ ...mock, config: { ...themeConfig, ...mock.config } });
  }

  private readonly syncVisibility = (): void => {
    this.runtime?.setRenderingEnabled(this.inViewport && this.document.visibilityState !== "hidden");
  };

  private readonly reportError = (message: string): void => {
    if (this.destroyed) return;
    try {
      this.options.onError?.(message);
    } catch (error) {
      console.error("QmlViewer onError callback failed", error);
    }
  };

  private stop(): void {
    this.controller?.abort();
    this.observer?.disconnect();
    this.document.removeEventListener("visibilitychange", this.syncVisibility);
    try {
      this.runtime?.shutdown();
    } catch (error) {
      // The browser still releases the frame if a crashed runtime cannot shut down.
      this.reportError(messageOf(error));
    } finally {
      this.frame?.remove();
      this.frame = undefined;
      this.runtime = undefined;
      this.initializing = undefined;
      this.controller = undefined;
      this.observer = undefined;
      this.inViewport = true;
    }
  }
}
