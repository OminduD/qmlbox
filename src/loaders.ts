import { unzipSync } from "fflate";
import { loadReferencedLazyAssets, setLazyAssets, type LazyAssetEntry } from "./lazyFiles";
import type { GitHubRepoOptions, ThemeFileMap } from "./types";

const encoder = new TextEncoder();
const githubApi = "https://api.github.com";
const maxZipBytes = 128 * 1024 * 1024;
const maxZipFiles = 4096;
const eagerAssetMaxBytes = 128 * 1024;
const videoBlobExt = /\.(mp4|webm|mov|m4v|ogv|ogg|mkv|avi)$/i;
const alwaysEagerFile = /(?:^|\/)(?:qmldir|metadata\.desktop)$|\.(?:qml|js|mjs|conf|user|json|txt|md|svg|m3u|pls)$/i;

export function normalizePath(path: string): string {
  const relativePath = path.replaceAll("\\", "/");
  const parts = relativePath.split("/");
  if (
    relativePath.startsWith("/") ||
    /^[A-Za-z]:/.test(relativePath) ||
    parts.includes("..") ||
    /[\u0000-\u001f\u007f]/.test(path)
  ) {
    throw new Error(`Invalid relative theme path: ${path}`);
  }

  const normalized = parts.filter((part) => part && part !== ".").join("/");
  if (!normalized) throw new Error("A theme file needs a relative path.");
  return normalized;
}

function insertFile(files: ThemeFileMap, path: string, bytes: Uint8Array): void {
  if (Object.hasOwn(files, path)) throw new Error(`Duplicate theme file: ${path}`);
  files[path] = bytes;
}

function newFileMap(): ThemeFileMap {
  return Object.create(null) as ThemeFileMap;
}

export function fromCodeString(source: string): ThemeFileMap {
  const files = newFileMap();
  files["Main.qml"] = encoder.encode(source);
  return files;
}

export async function fromSingleFile(file: File): Promise<ThemeFileMap> {
  const name = normalizePath(file.name);
  if (!/\.qml$/i.test(name)) throw new Error("Select a .qml file.");
  const files = newFileMap();
  files[name] = new Uint8Array(await file.arrayBuffer());
  return files;
}

export async function fromFolderInput(input: FileList | Iterable<File>): Promise<ThemeFileMap> {
  const uploads = Array.from(input, (file) => ({
    file,
    path: normalizePath(file.webkitRelativePath || file.name),
  }));
  if (!uploads.length) throw new Error("The selected folder contains no files.");

  const root = uploads[0]!.path.split("/")[0] + "/";
  const stripRoot = uploads.every(({ path }) => path.startsWith(root));
  const files = newFileMap();
  for (const { file, path } of uploads) {
    insertFile(files, stripRoot ? path.slice(root.length) : path, new Uint8Array(await file.arrayBuffer()));
  }
  return files;
}

export async function fromZipFile(file: Blob): Promise<ThemeFileMap> {
  if (file.size > maxZipBytes) throw new Error("The ZIP exceeds 128 MiB.");

  let expandedBytes = 0;
  let fileCount = 0;
  const paths = new Set<string>();
  const archive = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter({ name, originalSize }) {
      if (name.endsWith("/") || name.endsWith("\\")) return false;
      const path = normalizePath(name);
      if (path === "__proto__" || paths.has(path)) throw new Error(`Invalid or duplicate ZIP entry: ${path}`);
      paths.add(path);
      expandedBytes += originalSize;
      fileCount += 1;
      if (expandedBytes > maxZipBytes || fileCount > maxZipFiles) {
        throw new Error("The ZIP exceeds 128 MiB unpacked or contains more than 4096 files.");
      }
      return true;
    },
  });

  const entries = Object.entries(archive).map(([path, bytes]) => [normalizePath(path), bytes] as const);
  if (!entries.length) throw new Error("The ZIP contains no files.");
  let prefix = "";
  // A ZIP created from a directory often wraps the theme in that directory.
  for (const part of entries[0]![0].split("/").slice(0, -1)) {
    const candidate = `${prefix}${part}/`;
    if (!entries.every(([path]) => path.startsWith(candidate))) break;
    prefix = candidate;
  }

  const files = newFileMap();
  for (const [path, bytes] of entries) insertFile(files, path.slice(prefix.length), bytes);
  return files;
}

interface GitTreeEntry {
  path: string;
  sha: string;
  type: "blob" | "tree" | "commit";
  mode?: string;
  size?: number;
}

interface GitTree {
  tree: GitTreeEntry[];
  truncated: boolean;
}

class GitHubRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export async function fromGitHubRepo(url: string, options: GitHubRepoOptions = {}): Promise<ThemeFileMap> {
  const repoUrl = new URL(url);
  const [owner, repoName, view, ...treePath] = repoUrl.pathname
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent);
  const repo = repoName?.replace(/\.git$/, "");
  if (
    repoUrl.protocol !== "https:" ||
    repoUrl.host !== "github.com" ||
    !owner || !repo ||
    !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo) ||
    (view !== undefined && (view !== "tree" || !treePath.length))
  ) {
    throw new Error("Enter a GitHub repository URL or a URL pointing to a folder in that repository.");
  }

  const repoEndpoint = `${githubApi}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const headers = new Headers({ Accept: "application/vnd.github+json" });
  const controller = new AbortController();
  const signal = options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal;
  if (options.token) headers.set("Authorization", `Bearer ${options.token}`);

  async function request(path: string, raw = false): Promise<Response> {
    const requestHeaders = new Headers(headers);
    if (raw) requestHeaders.set("Accept", "application/vnd.github.raw+json");
    const response = await fetch(repoEndpoint + path, {
      headers: requestHeaders,
      signal,
    });
    if (!response.ok) {
      const limited = response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0";
      const message = limited
        ? "The GitHub API rate limit was reached."
        : `GitHub returned HTTP ${response.status} for ${owner}/${repo}${path}.`;
      throw new GitHubRequestError(response.status, message);
    }
    return response;
  }

  async function readTree(ref: string, recursive: boolean): Promise<GitTree> {
    const path = `/git/trees/${encodeURIComponent(ref)}${recursive ? "?recursive=1" : ""}`;
    return (await request(path)).json() as Promise<GitTree>;
  }

  let ref = options.ref;
  let directory = options.subdirectory ?? "";
  let result: GitTree | undefined;
  if (!ref && treePath.length) {
    // GitHub tree URLs do not delimit slashes in branch names from folder separators.
    for (let length = treePath.length; length > 0; length--) {
      const candidate = treePath.slice(0, length).join("/");
      try {
        result = await readTree(candidate, true);
        ref = candidate;
        directory = options.subdirectory ?? treePath.slice(length).join("/");
        break;
      } catch (error) {
        if (!(error instanceof GitHubRequestError) || error.status !== 404 || length === 1) throw error;
      }
    }
  } else if (!ref) {
    const info = await (await request("")).json() as { default_branch: string };
    ref = info.default_branch;
  } else if (options.subdirectory === undefined && treePath.length) {
    const urlPath = treePath.join("/");
    if (urlPath.startsWith(ref + "/")) directory = urlPath.slice(ref.length + 1);
  }

  if (!ref) throw new Error("The GitHub repository has no branch to load.");
  const folder = directory ? normalizePath(directory.replace(/\/+$/, "")) : "";
  const prefix = folder ? `${folder}/` : "";
  result ??= await readTree(ref, true);

  async function readSubtrees(treeRef: string): Promise<GitTreeEntry[]> {
    const files: GitTreeEntry[] = [];
    const pending = [{ ref: treeRef, prefix: "" }];
    while (pending.length) {
      const subtree = pending.pop()!;
      const listing = await readTree(subtree.ref, false);
      if (listing.truncated) throw new Error("GitHub truncated a non-recursive tree listing.");
      for (const item of listing.tree) {
        const path = subtree.prefix + item.path;
        if (item.type === "tree") pending.push({ ref: item.sha, prefix: `${path}/` });
        else files.push({ ...item, path });
      }
    }
    return files;
  }

  let entries: GitTreeEntry[];
  if (!result.truncated) {
    entries = result.tree
      .filter((item) => item.path.startsWith(prefix))
      .map((item) => ({ ...item, path: item.path.slice(prefix.length) }));
  } else {
    let subtree = ref;
    for (const part of folder ? folder.split("/") : []) {
      const listing = await readTree(subtree, false);
      const match = listing.tree.find((item) => item.type === "tree" && item.path === part);
      if (!match) throw new Error(`The folder "${folder}" does not exist in the repository.`);
      subtree = match.sha;
    }
    entries = await readSubtrees(subtree);
  }

  const blobs = entries.filter((item) => item.type === "blob" && item.mode !== "120000");
  if (!blobs.length) throw new Error(`GitHub returned no regular files${folder ? ` in "${folder}"` : ""}.`);

  const files = newFileMap();
  const downloads = new Map<string, Promise<Uint8Array>>();
  const rawBase = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(ref)}`;

  const makeLazyEntry = (normalized: string, sha: string): LazyAssetEntry => {
    const fullRepoPath = prefix ? `${prefix}${normalized}` : normalized;
    const rawUrl = !options.token
      ? `${rawBase}/${fullRepoPath.split("/").map(encodeURIComponent).join("/")}`
      : undefined;

    return {
      remoteUrl: rawUrl,
      load(fetchSignal?: AbortSignal) {
        let download = downloads.get(sha);
        if (!download) {
          const activeSignal = fetchSignal ?? signal;
          if (rawUrl) {
            download = fetch(rawUrl, { signal: activeSignal }).then(async (response) => {
              if (!response.ok) {
                throw new GitHubRequestError(response.status, `GitHub returned HTTP ${response.status} for ${fullRepoPath}.`);
              }
              return new Uint8Array(await response.arrayBuffer());
            });
          } else {
            download = request(`/git/blobs/${encodeURIComponent(sha)}`, true)
              .then((response) => response.arrayBuffer())
              .then((buffer) => new Uint8Array(buffer));
          }
          downloads.set(sha, download);
        }
        return download;
      },
    };
  };

  const eagerBlobs: Array<{ normalized: string; entry: LazyAssetEntry }> = [];
  const lazyAssets = new Map<string, LazyAssetEntry>();
  const seenPaths = new Set<string>();

  for (const blob of blobs) {
    const normalized = normalizePath(blob.path);
    if (seenPaths.has(normalized)) throw new Error(`Duplicate theme file: ${normalized}`);
    seenPaths.add(normalized);
    const entry = makeLazyEntry(normalized, blob.sha);
    const shouldEager = options.preloadAll ||
      alwaysEagerFile.test(normalized) ||
      (!videoBlobExt.test(normalized) && (blob.size === undefined || blob.size <= eagerAssetMaxBytes));
    if (shouldEager) {
      eagerBlobs.push({ normalized, entry });
    } else {
      lazyAssets.set(normalized, entry);
    }
  }

  let next = 0;
  async function downloadFiles(): Promise<void> {
    while (!signal.aborted && next < eagerBlobs.length) {
      const { normalized, entry } = eagerBlobs[next++]!;
      insertFile(files, normalized, await entry.load(signal));
    }
    signal.throwIfAborted();
  }

  try {
    if (eagerBlobs.length) {
      await Promise.all(Array.from({ length: Math.min(6, eagerBlobs.length) }, downloadFiles));
    }
    if (lazyAssets.size) {
      setLazyAssets(files, lazyAssets);
      await loadReferencedLazyAssets(files, {}, undefined, signal);
    }
  } catch (error) {
    controller.abort(error);
    throw error;
  }
  return files;
}
