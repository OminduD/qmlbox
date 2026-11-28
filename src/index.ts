import { fromCodeString, normalizePath } from "./loaders";
import { resolveTheme } from "./sddmParser";
import type { QmlViewerOptions, SddmMockConfig, ThemeFiles } from "./types";
import { loadWasmRuntime } from "./wasmLoader";
import type { EmscriptenModule } from "./wasmLoader";

export { fromCodeString, fromSingleFile, fromFolderInput, fromZipFile, fromGitHubRepo } from "./loaders";
export { parseIni, parseThemeConfig } from "./sddmParser";
export type { IniFile } from "./sddmParser";
export type * from "./types";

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
  private generation = 0;
  private destroyed = false;
  private inViewport = true;

  constructor(private readonly options: QmlViewerOptions) {
    this.document = options.container.ownerDocument;
    this.sddmConfig = options.sddmConfig;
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

  async renderThemeFiles(input: ThemeFiles, entryFile?: string): Promise<void> {
    let prepared: ReturnType<typeof prepareFiles>;
    let theme: ReturnType<typeof resolveTheme>;
    try {
      prepared = prepareFiles(input);
      theme = resolveTheme(prepared.files, entryFile);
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
      for (const [path, data] of Object.entries(prepared.files)) runtime.FS.writeFile(`${root}/${path}`, data);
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

  renderCode(qmlSource: string): Promise<void> {
    return this.renderThemeFiles(fromCodeString(qmlSource), "Main.qml");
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
