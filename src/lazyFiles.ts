import { resolveTheme } from "./sddmParser";
import type { ThemeConfigValue, ThemeFiles } from "./types";

export interface LazyAssetEntry {
  remoteUrl?: string;
  load(signal?: AbortSignal): Promise<Uint8Array>;
}

const LAZY_ASSETS = Symbol("qmlbox.lazyAssets");
const VIDEO_FILE_EXT = /\.(mp4|webm|mov|m4v|ogv|mkv|avi)(\?|#|$)/i;
const ASSET_REF_IN_QML = /["']([^"'\r\n]+\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico|ttf|otf|woff2?))["']/gi;
const decoder = new TextDecoder();

type WithLazyAssets = ThemeFiles & {
  [LAZY_ASSETS]?: Map<string, LazyAssetEntry>;
};

export function setLazyAssets(files: ThemeFiles, assets: Map<string, LazyAssetEntry>): void {
  Object.defineProperty(files, LAZY_ASSETS, {
    value: assets,
    enumerable: false,
    configurable: true,
  });
}

export function getLazyAssets(files: ThemeFiles): Map<string, LazyAssetEntry> | undefined {
  return (files as WithLazyAssets)[LAZY_ASSETS];
}

function readUtf8(data: Uint8Array | string | undefined): string {
  if (!data) return "";
  return typeof data === "string" ? data : decoder.decode(data);
}

function resolveCandidateKeys(
  rawRef: string,
  baseDir: string,
  lazyAssets: Map<string, LazyAssetEntry>,
): string[] {
  const clean = rawRef.trim().replaceAll("\\", "/").replace(/^\.\//, "");
  if (!clean || /^[a-z]+:/i.test(clean)) return [];

  const candidates = new Set<string>();
  const normalizedBase = baseDir.endsWith("/") ? baseDir : (baseDir ? `${baseDir}/` : "");

  // Try direct relative to theme root / baseDir
  const joined = `${normalizedBase}${clean}`;
  const stack: string[] = [];
  for (const part of joined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  const resolved = stack.join("/");
  if (resolved) candidates.add(resolved);
  candidates.add(clean);

  // Match suffix for config keys like FontFile="Doto-Regular.ttf" -> "Fonts/Doto-Regular.ttf"
  for (const key of lazyAssets.keys()) {
    if (key === clean || key.endsWith(`/${clean}`)) {
      candidates.add(key);
    }
  }

  return Array.from(candidates).filter((key) => lazyAssets.has(key));
}

export async function loadReferencedLazyAssets(
  files: ThemeFiles,
  themeConfig: Record<string, string>,
  overrideConfig?: Record<string, ThemeConfigValue>,
  signal?: AbortSignal,
): Promise<void> {
  const lazyAssets = getLazyAssets(files);
  if (!lazyAssets || lazyAssets.size === 0) return;

  let root = "";
  try {
    root = resolveTheme(files).root;
  } catch {
    // Ignore if entry isn't resolved yet.
  }

  const wanted = new Set<string>();
  const mergedConfig: Record<string, string> = { ...themeConfig };
  if (overrideConfig) {
    for (const [k, v] of Object.entries(overrideConfig)) mergedConfig[k] = String(v);
  }

  for (const [key, value] of Object.entries(mergedConfig)) {
    if (!value || VIDEO_FILE_EXT.test(value)) continue;
    if (
      /background|placeholder|fontfile|screenshot|icon|avatar|image|logo/i.test(key) ||
      /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico|ttf|otf|woff2?)$/i.test(value)
    ) {
      for (const match of resolveCandidateKeys(value, root, lazyAssets)) {
        wanted.add(match);
      }
    }
  }

  for (const [path, data] of Object.entries(files)) {
    if (!/\.qml$/i.test(path)) continue;
    const text = readUtf8(data);
    const slash = path.lastIndexOf("/");
    const dir = slash >= 0 ? path.slice(0, slash + 1) : "";
    for (const m of text.matchAll(ASSET_REF_IN_QML)) {
      const ref = m[1];
      if (!ref || VIDEO_FILE_EXT.test(ref)) continue;
      for (const match of resolveCandidateKeys(ref, dir, lazyAssets)) {
        wanted.add(match);
      }
    }
  }

  const targets = Array.from(wanted);
  if (!targets.length) return;

  await Promise.all(
    targets.map(async (path) => {
      const entry = lazyAssets.get(path);
      if (!entry || Object.hasOwn(files, path)) return;
      const bytes = await entry.load(signal);
      files[path] = bytes;
      lazyAssets.delete(path);
    }),
  );
}
