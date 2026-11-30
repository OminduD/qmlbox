import * as fs from "node:fs";
import * as path from "node:path";
import { normalizeBasePath, resolveWasmDir, WASM_FILENAMES } from "./wasmAssets";

export interface QmlboxViteOptions {
  /** Public URL path where the Qt WebAssembly runtime will be served. Defaults to "/qml-runtime/". */
  basePath?: string;
}

interface IncomingRequest {
  method?: string;
  url?: string;
}

interface ServerResponse {
  statusCode: number;
  setHeader(name: string, value: string | number): void;
  end(): void;
}

interface ViteServer {
  middlewares: {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    use(handler: (req: any, res: any, next: () => void) => void): unknown;
  };
}

interface ViteBundleContext {
  emitFile(file: { type: "asset"; fileName: string; source: Uint8Array }): void;
}

export interface QmlboxVitePlugin {
  name: string;
  config(): { define: Record<string, string> };
  configureServer(server: ViteServer): void;
  configurePreviewServer(server: ViteServer): void;
  generateBundle(this: ViteBundleContext): void;
}

function contentTypeFor(filename: string): string {
  return filename.endsWith(".wasm")
    ? "application/wasm"
    : "application/javascript; charset=utf-8";
}

function createMiddleware(basePath: string, wasmDir: string, cacheControl: string) {
  return (req: IncomingRequest, res: ServerResponse, next: () => void): void => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    const pathname = (req.url ?? "").split("?")[0] ?? "";
    if (!pathname.startsWith(basePath)) {
      next();
      return;
    }
    const name = pathname.slice(basePath.length);
    if (!WASM_FILENAMES.includes(name as (typeof WASM_FILENAMES)[number])) {
      next();
      return;
    }

    const filePath = path.join(wasmDir, name);
    if (!fs.existsSync(filePath)) {
      next();
      return;
    }
    const stat = fs.statSync(filePath);
    res.statusCode = 200;
    res.setHeader("Content-Type", contentTypeFor(name));
    res.setHeader("Content-Length", stat.size);
    res.setHeader("Cache-Control", cacheControl);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  };
}

/** Vite plugin that serves and bundles the qmlbox Qt WebAssembly runtime without manual file copying. */
export function qmlbox(options: QmlboxViteOptions = {}): QmlboxVitePlugin {
  const basePath = normalizeBasePath(options.basePath);
  const outputSubdir = basePath.replace(/^\/+|\/+$/g, "");
  const wasmDir = resolveWasmDir();
  const devMiddleware = createMiddleware(basePath, wasmDir, "no-cache");
  const previewMiddleware = createMiddleware(basePath, wasmDir, "public, max-age=3600");

  return {
    name: "qmlbox",
    config() {
      return {
        define: {
          "globalThis.__QMLBOX_WASM_BASE_URL__": JSON.stringify(basePath),
        },
        optimizeDeps: {
          exclude: ["qmlbox"],
        },
      };
    },
    configureServer(server) {
      server.middlewares.use(devMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(previewMiddleware);
    },
    generateBundle() {
      for (const name of WASM_FILENAMES) {
        const source = fs.readFileSync(path.join(wasmDir, name));
        const fileName = outputSubdir ? `${outputSubdir}/${name}` : name;
        this.emitFile({ type: "asset", fileName, source });
      }
    },
  };
}

export default qmlbox;
