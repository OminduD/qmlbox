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
    throw new Error("The Qt runtime is missing the qml-web-viewer exports.");
  }
  return runtime;
}
