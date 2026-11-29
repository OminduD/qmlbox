import * as path from "node:path";
import { normalizeBasePath, syncWasmFiles } from "./wasmAssets";

export interface QmlboxNextOptions {
  /** Public URL path where the Qt WebAssembly runtime is served. Defaults to "/qml-runtime/". */
  basePath?: string;
  /** Target directory relative to the Next.js project root. Defaults to "public/qml-runtime". */
  publicDir?: string;
}

interface NextHeaderEntry {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

/**
 * Next.js config wrapper that syncs the qmlbox Qt WebAssembly runtime into `public/`
 * and configures `NEXT_PUBLIC_QMLBOX_WASM_BASE_URL` for Turbopack, Webpack, and static exports.
 */
export function withQmlbox<T extends Record<string, unknown>>(
  nextConfig: T = {} as T,
  options: QmlboxNextOptions = {},
): T {
  const basePath = normalizeBasePath(options.basePath);
  const publicDir = options.publicDir ?? path.join("public", basePath.replace(/^\/+|\/+$/g, "") || "qml-runtime");
  syncWasmFiles(path.resolve(process.cwd(), publicDir));

  const existingEnv = (nextConfig.env as Record<string, string> | undefined) ?? {};
  const existingHeaders = nextConfig.headers as (() => Promise<NextHeaderEntry[]>) | undefined;

  return {
    ...nextConfig,
    env: {
      ...existingEnv,
      NEXT_PUBLIC_QMLBOX_WASM_BASE_URL: basePath,
    },
    async headers() {
      const baseHeaders = existingHeaders ? await existingHeaders() : [];
      return [
        ...baseHeaders,
        {
          source: `${basePath}:file*.wasm`,
          headers: [{ key: "Content-Type", value: "application/wasm" }],
        },
      ];
    },
  };
}

export default withQmlbox;
