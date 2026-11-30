export interface EmscriptenModule {
  FS: {
    mkdirTree(path: string): void;
    writeFile(path: string, data: string | Uint8Array): void;
  };
  loadMainQml(path: string, importDirectory: string): string;
  updateSddmConfig(config: string): void;
  clearWorkspace(): boolean;
  setRenderingEnabled(enabled: boolean): void;
  shutdown(): void;
}

interface QtLoaderConfig {
  locateFile(name: string): string;
  qmlViewerWarning(message: string): void;
  qt: {
    containerElements: HTMLElement[];
    entryFunction: (config: unknown) => Promise<EmscriptenModule>;
    module: Promise<WebAssembly.Module>;
    onExit: (status: { crashed: boolean; text?: string; code?: number }) => void;
  };
}

interface QtWindow extends Window {
  Array: ArrayConstructor;
  Promise: PromiseConstructor;
  console: Console;
  qtLoad?: (config: QtLoaderConfig) => Promise<EmscriptenModule>;
  qml_engine_entry?: QtLoaderConfig["qt"]["entryFunction"];
  createQtAppInstance?: QtLoaderConfig["qt"]["entryFunction"];
}

function loadScript(doc: Document, url: string, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  const script = doc.createElement("script");
  script.src = url;

  return new Promise((resolve, reject) => {
    function finish(error?: unknown) {
      script.onload = null;
      script.onerror = null;
      signal.removeEventListener("abort", abort);
      if (error === undefined) resolve();
      else {
        script.remove();
        reject(error);
      }
    }

    function abort() {
      finish(signal.reason);
    }

    script.onload = () => finish();
    script.onerror = () => finish(new Error(`Could not load Qt runtime script ${url}.`));
    signal.addEventListener("abort", abort, { once: true });
    doc.head.append(script);
  });
}

async function compileWasm(
  url: string,
  signal: AbortSignal,
  progress: (percent: number) => void,
): Promise<WebAssembly.Module> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not download ${url} (HTTP ${response.status}).`);
  if (!response.body) throw new Error(`The WebAssembly response for ${url} was empty.`);

  const expected = Number(response.headers.get("content-length"));
  let received = 0;
  let lastPercent = 0;
  const counted = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.length;
      if (expected > 0) {
        const percent = Math.min(90, Math.floor(received / expected * 90));
        if (percent > lastPercent) {
          lastPercent = percent;
          progress(percent);
        }
      }
      controller.enqueue(chunk);
    },
  }));

  const wasm = await WebAssembly.compileStreaming(new Response(counted, {
    headers: { "Content-Type": "application/wasm" },
  }));
  if (lastPercent < 90) progress(90);
  return wasm;
}

function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => reject(signal.reason);
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
  });
}

const LOADER_STYLES = `
  .qmlbox-loader-overlay {
    position: fixed;
    inset: 0;
    z-index: 2147483647;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #161b22;
    opacity: 1;
    transition: opacity 0.2s ease-out, display 0.2s allow-discrete;
    pointer-events: auto;
  }

  .qmlbox-loader-overlay[hidden] {
    display: none;
    opacity: 0;
    pointer-events: none;
  }

  @starting-style {
    .qmlbox-loader-overlay:not([hidden]) {
      opacity: 0;
    }
  }

  .qmlbox-loader-container {
    --uib-size: 45px;
    --uib-color: #e6edf3;
    --uib-speed: 1.75s;
    position: relative;
    height: var(--uib-size);
    width: var(--uib-size);
    animation: qmlbox-loader-rotate calc(var(--uib-speed) * 4) linear infinite;
  }

  @media (prefers-reduced-motion: reduce) {
    .qmlbox-loader-container {
      --uib-speed: 7s;
    }
  }

  @keyframes qmlbox-loader-rotate {
    0% {
      transform: rotate(0deg);
    }
    100% {
      transform: rotate(360deg);
    }
  }

  .qmlbox-loader-particle {
    position: absolute;
    top: 0%;
    left: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    width: 100%;
  }

  .qmlbox-loader-particle:nth-child(1) { --uib-delay: 0; transform: rotate(8deg); }
  .qmlbox-loader-particle:nth-child(2) { --uib-delay: -0.4; transform: rotate(36deg); }
  .qmlbox-loader-particle:nth-child(3) { --uib-delay: -0.9; transform: rotate(72deg); }
  .qmlbox-loader-particle:nth-child(4) { --uib-delay: -0.5; transform: rotate(90deg); }
  .qmlbox-loader-particle:nth-child(5) { --uib-delay: -0.3; transform: rotate(144deg); }
  .qmlbox-loader-particle:nth-child(6) { --uib-delay: -0.2; transform: rotate(180deg); }
  .qmlbox-loader-particle:nth-child(7) { --uib-delay: -0.6; transform: rotate(216deg); }
  .qmlbox-loader-particle:nth-child(8) { --uib-delay: -0.7; transform: rotate(252deg); }
  .qmlbox-loader-particle:nth-child(9) { --uib-delay: -0.1; transform: rotate(300deg); }
  .qmlbox-loader-particle:nth-child(10) { --uib-delay: -0.8; transform: rotate(324deg); }
  .qmlbox-loader-particle:nth-child(11) { --uib-delay: -1.2; transform: rotate(335deg); }
  .qmlbox-loader-particle:nth-child(12) { --uib-delay: -0.5; transform: rotate(290deg); }
  .qmlbox-loader-particle:nth-child(13) { --uib-delay: -0.2; transform: rotate(240deg); }

  .qmlbox-loader-particle::before {
    content: "";
    position: absolute;
    height: 17.5%;
    width: 17.5%;
    border-radius: 50%;
    background-color: var(--uib-color);
    flex-shrink: 0;
    transition: background-color 0.3s ease;
    --uib-d: calc(var(--uib-delay) * var(--uib-speed));
    animation: qmlbox-loader-orbit var(--uib-speed) linear var(--uib-d) infinite;
  }

  @keyframes qmlbox-loader-orbit {
    0% { transform: translate(calc(var(--uib-size) * 0.5)) scale(0.73684); opacity: 0.65; }
    5% { transform: translate(calc(var(--uib-size) * 0.4)) scale(0.684208); opacity: 0.58; }
    10% { transform: translate(calc(var(--uib-size) * 0.3)) scale(0.631576); opacity: 0.51; }
    15% { transform: translate(calc(var(--uib-size) * 0.2)) scale(0.578944); opacity: 0.44; }
    20% { transform: translate(calc(var(--uib-size) * 0.1)) scale(0.526312); opacity: 0.37; }
    25% { transform: translate(0%) scale(0.47368); opacity: 0.3; }
    30% { transform: translate(calc(var(--uib-size) * -0.1)) scale(0.526312); opacity: 0.37; }
    35% { transform: translate(calc(var(--uib-size) * -0.2)) scale(0.578944); opacity: 0.44; }
    40% { transform: translate(calc(var(--uib-size) * -0.3)) scale(0.631576); opacity: 0.51; }
    45% { transform: translate(calc(var(--uib-size) * -0.4)) scale(0.684208); opacity: 0.58; }
    50% { transform: translate(calc(var(--uib-size) * -0.5)) scale(0.73684); opacity: 0.65; }
    55% { transform: translate(calc(var(--uib-size) * -0.4)) scale(0.789472); opacity: 0.72; }
    60% { transform: translate(calc(var(--uib-size) * -0.3)) scale(0.842104); opacity: 0.79; }
    65% { transform: translate(calc(var(--uib-size) * -0.2)) scale(0.894736); opacity: 0.86; }
    70% { transform: translate(calc(var(--uib-size) * -0.1)) scale(0.947368); opacity: 0.93; }
    75% { transform: translate(0%) scale(1); opacity: 1; }
    80% { transform: translate(calc(var(--uib-size) * 0.1)) scale(0.947368); opacity: 0.93; }
    85% { transform: translate(calc(var(--uib-size) * 0.2)) scale(0.894736); opacity: 0.86; }
    90% { transform: translate(calc(var(--uib-size) * 0.3)) scale(0.842104); opacity: 0.79; }
    95% { transform: translate(calc(var(--uib-size) * 0.4)) scale(0.789472); opacity: 0.72; }
    100% { transform: translate(calc(var(--uib-size) * 0.5)) scale(0.73684); opacity: 0.65; }
  }
`;

export function mountFrameLoader(doc: Document): HTMLElement {
  const existing = doc.querySelector<HTMLElement>(".qmlbox-loader-overlay");
  if (existing) return existing;

  Object.assign(doc.body.style, { margin: "0", overflow: "hidden", background: "#161b22" });
  const style = doc.createElement("style");
  style.textContent = LOADER_STYLES;
  doc.head.append(style);

  const overlay = doc.createElement("div");
  overlay.className = "qmlbox-loader-overlay";
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-label", "Loading QML preview");

  const container = doc.createElement("div");
  container.className = "qmlbox-loader-container";
  container.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 13; i++) {
    const particle = doc.createElement("div");
    particle.className = "qmlbox-loader-particle";
    container.append(particle);
  }
  overlay.append(container);
  doc.body.append(overlay);
  return overlay;
}

export async function loadWasmRuntime(
  frame: HTMLIFrameElement,
  baseUrl: string,
  maxPixelRatio: number,
  signal: AbortSignal,
  progress: (percent: number) => void,
  onError: (message: string) => void,
  onConsoleMessage?: (text: string) => boolean,
  onWarning?: (message: string) => void,
): Promise<EmscriptenModule> {
  const doc = frame.contentDocument;
  const win = frame.contentWindow as QtWindow | null;
  const parentWindow = frame.ownerDocument.defaultView;
  if (!doc || !win || !parentWindow) throw new Error("Could not open the Qt viewer frame.");

  if (onConsoleMessage) {
    const wrapConsole = (method: "log" | "debug") => {
      const original = win.console[method].bind(win.console);
      win.console[method] = (...args: unknown[]) => {
        const text = args.map((arg) => (typeof arg === "string" ? arg : String(arg))).join(" ");
        if (!onConsoleMessage(text)) original(...args);
      };
    };
    wrapConsole("log");
    wrapConsole("debug");
  }

  // Qt uses the frame's window.devicePixelRatio to size the physical canvas.
  Object.defineProperty(win, "devicePixelRatio", {
    configurable: true,
    get: () => Math.min(parentWindow.devicePixelRatio || 1, maxPixelRatio),
  });

  const viewport = doc.createElement("meta");
  viewport.name = "viewport";
  viewport.content = "width=device-width, initial-scale=1";
  doc.head.append(viewport);

  const screen = doc.createElement("div");
  Object.assign(doc.body.style, { margin: "0", overflow: "hidden", background: "#161b22" });
  Object.assign(screen.style, { width: "100vw", height: "100vh", overflow: "hidden" });
  doc.body.append(screen);
  mountFrameLoader(doc);

  const base = new URL(baseUrl, frame.ownerDocument.baseURI);
  if (!base.pathname.endsWith("/")) base.pathname += "/";
  const locate = (name: string) => new URL(name, base).href;
  progress(0);

  const [wasm] = await Promise.all([
    compileWasm(locate("qml_engine.wasm"), signal, progress),
    loadScript(doc, locate("qtloader.js"), signal),
    loadScript(doc, locate("qml_engine.js"), signal),
  ]);
  signal.throwIfAborted();

  const entryFunction = win.qml_engine_entry ?? win.createQtAppInstance;
  if (typeof win.qtLoad !== "function" || typeof entryFunction !== "function") {
    throw new Error(
      `The Qt scripts did not expose the expected WebAssembly entry points (qtLoad=${typeof win.qtLoad}, qml_engine_entry=${typeof win.qml_engine_entry}, createQtAppInstance=${typeof win.createQtAppInstance}).`,
    );
  }

  progress(95);
  signal.throwIfAborted();
  const runtime = await untilAborted(win.qtLoad({
    locateFile: locate,
    qmlViewerWarning: (message) => queueMicrotask(() => {
      if (!signal.aborted) (onWarning ?? onError)(message);
    }),
    qt: {
      // Emscripten val::isArray() checks `instanceof global("Array")` in the iframe's realm.
      containerElements: win.Array.of(screen),
      entryFunction,
      module: win.Promise.resolve(wasm),
      onExit: ({ crashed, code, text }) => {
        if (!signal.aborted && (crashed || code)) onError(text || `The Qt runtime exited (${code ?? "unknown error"}).`);
      },
    },
  }), signal);

  if (!runtime.FS || typeof runtime.loadMainQml !== "function" ||
      typeof runtime.updateSddmConfig !== "function" || typeof runtime.clearWorkspace !== "function" ||
      typeof runtime.setRenderingEnabled !== "function" || typeof runtime.shutdown !== "function") {
    throw new Error("The Qt runtime is missing the qmlbox exports.");
  }
  return runtime;
}
