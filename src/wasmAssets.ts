import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

export const WASM_FILENAMES = ["qtloader.js", "qml_engine.js", "qml_engine.wasm"] as const;

export function normalizeBasePath(basePath = "/qml-runtime/"): string {
  const trimmed = basePath.trim() || "/qml-runtime/";
  const withLeading = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeading.endsWith("/") ? withLeading : `${withLeading}/`;
}

export function resolveWasmDir(): string {
  const currentDir = typeof __dirname !== "undefined"
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(currentDir, "../wasm");
  if (fs.existsSync(candidate)) return candidate;
  return path.resolve(currentDir, "./wasm");
}

export function syncWasmFiles(targetDir: string): string[] {
  const sourceDir = resolveWasmDir();
  fs.mkdirSync(targetDir, { recursive: true });
  const copied: string[] = [];

  for (const name of WASM_FILENAMES) {
    const src = path.join(sourceDir, name);
    const dest = path.join(targetDir, name);
    const srcStat = fs.statSync(src);
    let upToDate = false;
    if (fs.existsSync(dest)) {
      const destStat = fs.statSync(dest);
      upToDate = destStat.size === srcStat.size && destStat.mtimeMs >= srcStat.mtimeMs;
    }
    if (!upToDate) {
      fs.copyFileSync(src, dest);
      copied.push(name);
    }
  }
  return copied;
}
