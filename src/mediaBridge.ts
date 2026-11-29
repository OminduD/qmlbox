import type { LazyAssetEntry } from "./lazyFiles";
import type { ThemeFiles } from "./types";
import type { EmscriptenModule } from "./wasmLoader";

export const MEDIA_PREFIX = "__QMLBOX_MEDIA__:";
export const MEDIA_FS_DIR = "/workspace/__qmlbox_media";

const CONVERTIBLE_IMAGE_EXT = /\.(webp|avif|ico)$/i;
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv|ogg|mkv)(\?|#|$)/i;
const AUDIO_EXT = /\.(mp3|wav|oga|aac|m4a|flac|opus)(\?|#|$)/i;
const FALLBACK_IMAGE_EXTS = [".gif", ".webp", ".avif", ".png", ".jpg", ".jpeg", ".bmp"] as const;

interface MediaCommand {
  id: string;
  action: "play" | "pause" | "stop" | "seek" | "props" | "dispose";
  source?: string;
  playlistSource?: string;
  playbackMode?: number;
  loops?: number;
  playbackRate?: number;
  muted?: boolean;
  volume?: number;
  position?: number;
}

interface ImageDecoderFrameResult {
  image: CanvasImageSource & { displayWidth?: number; displayHeight?: number; duration?: number | null; close?: () => void };
}

interface ImageDecoderInstance {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  decode(options?: { frameIndex?: number }): Promise<ImageDecoderFrameResult>;
  close(): void;
}

type ImageDecoderCtor = new (init: { data: Uint8Array; type: string }) => ImageDecoderInstance;

function mimeForPath(path: string): string {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    webp: "image/webp",
    avif: "image/avif",
    ico: "image/x-icon",
    mp4: "video/mp4",
    m4v: "video/mp4",
    webm: "video/webm",
    mov: "video/quicktime",
    ogv: "video/ogg",
    ogg: "audio/ogg",
    mkv: "video/x-matroska",
    mp3: "audio/mpeg",
    wav: "audio/wav",
    oga: "audio/ogg",
    aac: "audio/aac",
    m4a: "audio/mp4",
    flac: "audio/flac",
    opus: "audio/opus",
  };
  return map[ext] ?? "application/octet-stream";
}

function encodeUncompressedGif(
  frames: Array<{ rgba: Uint8ClampedArray; delayCs: number }>,
  width: number,
  height: number,
): Uint8Array {
  // 6x6x6 RGB web-safe palette (0..215) + index 216 transparent, padded to 256 entries.
  const out: number[] = [];
  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    out.push(v & 0xff, (v >> 8) & 0xff);
  };

  pushStr("GIF89a");
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 216, 0); // Global color table (256 entries), bg index 216

  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        out.push(r * 51, g * 51, b * 51);
      }
    }
  }
  for (let i = 216; i < 256; i++) out.push(0, 0, 0);

  // Netscape 2.0 infinite loop application extension
  out.push(0x21, 0xff, 11);
  pushStr("NETSCAPE2.0");
  out.push(3, 1, 0, 0, 0);

  for (const frame of frames) {
    out.push(0x21, 0xf9, 4, 0x09); // dispose=2 (restore bg), transparent=1
    pushU16(Math.max(2, Math.round(frame.delayCs)));
    out.push(216, 0);

    out.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    out.push(0);

    // Emit 9-bit uncompressed LZW codes with periodic clear codes (256) so no dictionary table is needed.
    const minCodeSize = 8;
    out.push(minCodeSize);
    const subBlocks: number[] = [];
    let bitBuf = 0;
    let bitCount = 0;
    const writeCode = (code: number) => {
      bitBuf |= code << bitCount;
      bitCount += 9;
      while (bitCount >= 8) {
        subBlocks.push(bitBuf & 0xff);
        bitBuf >>= 8;
        bitCount -= 8;
      }
    };

    writeCode(256); // Clear code
    let countSinceClear = 0;
    const pixels = width * height;
    for (let p = 0; p < pixels; p++) {
      const o = p * 4;
      const a = frame.rgba[o + 3] ?? 255;
      let idx = 216;
      if (a >= 128) {
        const r = Math.round(((frame.rgba[o] ?? 0) * 5) / 255);
        const g = Math.round(((frame.rgba[o + 1] ?? 0) * 5) / 255);
        const b = Math.round(((frame.rgba[o + 2] ?? 0) * 5) / 255);
        idx = r * 36 + g * 6 + b;
      }
      writeCode(idx);
      countSinceClear++;
      if (countSinceClear >= 250) {
        writeCode(256);
        countSinceClear = 0;
      }
    }
    writeCode(257); // EOI
    if (bitCount > 0) subBlocks.push(bitBuf & 0xff);

    for (let i = 0; i < subBlocks.length; i += 255) {
      const slice = subBlocks.slice(i, i + 255);
      out.push(slice.length, ...slice);
    }
    out.push(0);
  }

  out.push(0x3b);
  return new Uint8Array(out);
}

async function convertBrowserImage(bytes: Uint8Array, mime: string): Promise<Uint8Array> {
  if (typeof document === "undefined" || typeof createImageBitmap !== "function") return bytes;

  const Decoder = (globalThis as { ImageDecoder?: ImageDecoderCtor }).ImageDecoder;
  if (Decoder && (mime === "image/webp" || mime === "image/avif")) {
    let decoder: ImageDecoderInstance | undefined;
    try {
      decoder = new Decoder({ data: bytes, type: mime });
      await decoder.tracks.ready;
      const frameCount = decoder.tracks.selectedTrack?.frameCount ?? 1;
      if (frameCount > 1) {
        const first = await decoder.decode({ frameIndex: 0 });
        const rawW = first.image.displayWidth ?? 1;
        const rawH = first.image.displayHeight ?? 1;
        const scale = Math.min(1, 640 / Math.max(rawW, rawH));
        const width = Math.max(1, Math.round(rawW * scale));
        const height = Math.max(1, Math.round(rawH * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          const decodedFrames: Array<{ rgba: Uint8ClampedArray; delayCs: number }> = [];
          const cappedFrames = Math.min(frameCount, 120);
          for (let i = 0; i < cappedFrames; i++) {
            const res = i === 0 ? first : await decoder.decode({ frameIndex: i });
            ctx.clearRect(0, 0, width, height);
            ctx.drawImage(res.image, 0, 0, width, height);
            const delayCs = Math.max(2, Math.round(((res.image.duration ?? 80000) / 1000) / 10));
            decodedFrames.push({ rgba: ctx.getImageData(0, 0, width, height).data, delayCs });
            res.image.close?.();
          }
          return encodeUncompressedGif(decodedFrames, width, height);
        }
        first.image.close?.();
      }
    } catch {
      // Fall back to static createImageBitmap conversion below.
    } finally {
      decoder?.close();
    }
  }

  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const bitmap = await createImageBitmap(new Blob([copy], { type: mime }));
    try {
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return bytes;
      ctx.drawImage(bitmap, 0, 0);
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!png) return bytes;
      return new Uint8Array(await png.arrayBuffer());
    } finally {
      bitmap.close();
    }
  } catch {
    return bytes;
  }
}

/**
 * Converts browser-supported images that lack built-in Qt WASM plugins (such as `.webp`, `.avif`, `.ico`)
 * into PNG or animated GIF bytes stored at the original file path.
 */
export async function prepareBrowserMediaFiles(files: ThemeFiles): Promise<ThemeFiles> {
  const out: ThemeFiles = Object.create(null);
  const conversions: Promise<void>[] = [];

  for (const [path, data] of Object.entries(files)) {
    if (typeof data !== "string" && CONVERTIBLE_IMAGE_EXT.test(path)) {
      conversions.push(
        convertBrowserImage(data, mimeForPath(path)).then((converted) => {
          out[path] = converted;
        }),
      );
    } else {
      out[path] = data;
    }
  }

  await Promise.all(conversions);
  return out;
}

interface ActiveMedia {
  id: string;
  element: HTMLVideoElement | HTMLAudioElement;
  blobUrl?: string;
  isVideo: boolean;
  timer?: number;
  slot: 0 | 1;
  busy: boolean;
  canvas?: HTMLCanvasElement;
  ctx?: CanvasRenderingContext2D | null;
}

export class MediaBridge {
  private readonly entries = new Map<string, ActiveMedia>();
  private runtime?: EmscriptenModule;
  private files: Record<string, Uint8Array | string> = Object.create(null);
  private lazyAssets?: Map<string, LazyAssetEntry>;
  private themeRoot = "";
  private renderingEnabled = true;

  attach(runtime: EmscriptenModule): void {
    this.runtime = runtime;
    runtime.FS.mkdirTree(MEDIA_FS_DIR);
  }

  setThemeContext(
    themeRoot: string,
    files: ThemeFiles,
    lazyAssets?: Map<string, LazyAssetEntry>,
  ): void {
    this.reset();
    this.themeRoot = themeRoot.endsWith("/") ? themeRoot : `${themeRoot}/`;
    this.files = files;
    this.lazyAssets = lazyAssets;
    this.runtime?.FS.mkdirTree(MEDIA_FS_DIR);
  }

  setRenderingEnabled(enabled: boolean): void {
    this.renderingEnabled = enabled;
    for (const entry of this.entries.values()) {
      if (!entry.isVideo) continue;
      if (!enabled) {
        entry.element.pause();
      } else if (entry.element.dataset.qmlPlaying === "1") {
        void entry.element.play().catch(() => {});
      }
    }
  }

  handleConsoleLine(line: string): boolean {
    const trimmed = line.trim();
    const index = trimmed.indexOf(MEDIA_PREFIX);
    if (index === -1) return false;
    try {
      const cmd = JSON.parse(trimmed.slice(index + MEDIA_PREFIX.length)) as MediaCommand;
      this.dispatch(cmd);
    } catch {
      // Ignore malformed bridge payloads.
    }
    return true;
  }

  reset(): void {
    for (const id of Array.from(this.entries.keys())) this.disposeEntry(id);
  }

  private resolveVirtualPath(source: string): string | undefined {
    let clean = source.split(/[?#]/)[0] ?? "";
    if (clean.startsWith("file://")) clean = clean.slice("file://".length);
    if (this.themeRoot && clean.startsWith(this.themeRoot)) {
      return clean.slice(this.themeRoot.length);
    }
    const marker = /^\/workspace\/theme-\d+\//;
    if (marker.test(clean)) return clean.replace(marker, "");
    return undefined;
  }

  private async loadFallbackAsset(relPath: string): Promise<Uint8Array | string | undefined> {
    const dot = relPath.lastIndexOf(".");
    const stemPath = dot >= 0 ? relPath.slice(0, dot) : relPath;
    const slash = stemPath.lastIndexOf("/");
    const dir = slash >= 0 ? stemPath.slice(0, slash + 1) : "";
    const stem = slash >= 0 ? stemPath.slice(slash + 1) : stemPath;

    const candidates: string[] = [];
    for (const ext of FALLBACK_IMAGE_EXTS) {
      candidates.push(`${stemPath}${ext}`);
      candidates.push(`${dir}gifs/${stem}${ext}`);
    }

    for (const candidate of candidates) {
      if (Object.hasOwn(this.files, candidate)) {
        return this.files[candidate]!;
      }
      const lazy = this.lazyAssets?.get(candidate);
      if (lazy) {
        const raw = await lazy.load();
        const data = CONVERTIBLE_IMAGE_EXT.test(candidate)
          ? await convertBrowserImage(raw, mimeForPath(candidate))
          : raw;
        this.files[candidate] = data;
        this.lazyAssets?.delete(candidate);
        return data;
      }
    }
    return undefined;
  }

  private resolvePlaylistSource(playlistSource: string, playbackMode = 0): string | undefined {
    const rel = this.resolveVirtualPath(playlistSource);
    const data = rel !== undefined ? this.files[rel] : undefined;
    if (!data) return undefined;
    const text = typeof data === "string" ? data : new TextDecoder().decode(data);
    const items = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    if (!items.length) return undefined;
    const picked = playbackMode === 4
      ? items[Math.floor(Math.random() * items.length)]!
      : items[0]!;
    if (/^[a-z]+:/i.test(picked)) return picked;
    const slash = rel!.lastIndexOf("/");
    const dir = slash >= 0 ? rel!.slice(0, slash + 1) : "";
    return `${this.themeRoot}${dir}${picked}`;
  }

  private dispatch(cmd: MediaCommand): void {
    if (!cmd.id) return;
    if (cmd.action === "dispose") {
      this.disposeEntry(cmd.id);
      return;
    }

    let entry = this.entries.get(cmd.id);
    const resolvedSource = cmd.source || (cmd.playlistSource ? this.resolvePlaylistSource(cmd.playlistSource, cmd.playbackMode) : undefined);
    if (cmd.action === "play" && resolvedSource) {
      const currentSrc = entry?.element.dataset.qmlSource;
      if (!entry || currentSrc !== resolvedSource) {
        this.disposeEntry(cmd.id);
        entry = this.createEntry(cmd.id, resolvedSource);
      }
      if (!entry) return;
      this.applyProps(entry, cmd);
      entry.element.dataset.qmlPlaying = "1";
      if (this.renderingEnabled || !entry.isVideo) {
        void entry.element.play().catch(() => {
          entry!.element.muted = true;
          void entry!.element.play().catch(() => {});
        });
      }
      return;
    }

    if (!entry) return;
    if (cmd.action === "pause") {
      entry.element.dataset.qmlPlaying = "0";
      entry.element.pause();
    } else if (cmd.action === "stop") {
      entry.element.dataset.qmlPlaying = "0";
      entry.element.pause();
      entry.element.currentTime = 0;
    } else if (cmd.action === "seek" && typeof cmd.position === "number") {
      entry.element.currentTime = Math.max(0, cmd.position / 1000);
    } else if (cmd.action === "props") {
      this.applyProps(entry, cmd);
    }
  }

  private applyProps(entry: ActiveMedia, cmd: MediaCommand): void {
    if (typeof cmd.loops === "number") entry.element.loop = cmd.loops < 0;
    if (typeof cmd.playbackRate === "number" && cmd.playbackRate > 0) {
      entry.element.playbackRate = cmd.playbackRate;
    }
    if (typeof cmd.volume === "number") {
      entry.element.volume = Math.max(0, Math.min(1, cmd.volume));
    }
    if (typeof cmd.muted === "boolean") {
      entry.element.muted = cmd.muted;
    }
  }

  private createEntry(id: string, source: string): ActiveMedia | undefined {
    const relPath = this.resolveVirtualPath(source);
    const isAudio = AUDIO_EXT.test(source);
    const isVideo = !isAudio && VIDEO_EXT.test(source);

    let url = "";
    let blobUrl: string | undefined;
    let lazyToLoad: LazyAssetEntry | undefined;

    if (relPath !== undefined) {
      const data = this.files[relPath];
      if (data) {
        const bytes = typeof data === "string"
          ? new TextEncoder().encode(data)
          : new Uint8Array(data);
        blobUrl = URL.createObjectURL(new Blob([bytes], { type: mimeForPath(relPath) }));
        url = blobUrl;
      } else {
        const lazy = this.lazyAssets?.get(relPath);
        if (!lazy) return undefined;
        if (lazy.remoteUrl && isVideo) {
          // Stream remote public videos directly without buffering the whole file in MEMFS.
          url = lazy.remoteUrl;
        } else {
          lazyToLoad = lazy;
        }
      }
    } else if (/^https?:|^blob:|^data:/i.test(source)) {
      url = source;
    } else {
      return undefined;
    }

    const element = document.createElement(isAudio ? "audio" : "video");
    element.dataset.qmlSource = source;
    element.preload = "auto";
    if (!isAudio) {
      const video = element as HTMLVideoElement;
      video.playsInline = true;
      video.muted = true; // Allow guaranteed autoplay for background videos.
      video.crossOrigin = "anonymous";
    }

    const entry: ActiveMedia = {
      id,
      element,
      blobUrl,
      isVideo,
      slot: 0,
      busy: false,
    };

    if (isVideo) {
      const video = element as HTMLVideoElement;
      const captureFrame = () => {
        if (!this.runtime || entry.busy || !this.renderingEnabled) return;
        if (video.readyState < 2 || video.videoWidth <= 0 || video.videoHeight <= 0) return;

        entry.busy = true;
        const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
        const width = Math.max(2, Math.round(video.videoWidth * scale));
        const height = Math.max(2, Math.round(video.videoHeight * scale));
        const canvas = entry.canvas ??= document.createElement("canvas");
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          entry.ctx = canvas.getContext("2d");
        }
        entry.ctx?.drawImage(video, 0, 0, width, height);
        canvas.toBlob(async (blob) => {
          try {
            if (!blob || !this.runtime || !this.entries.has(id)) return;
            const frameBytes = new Uint8Array(await blob.arrayBuffer());
            const target = `${MEDIA_FS_DIR}/${id}_${entry.slot}.jpg`;
            entry.slot = entry.slot === 0 ? 1 : 0;
            this.runtime.FS.mkdirTree(MEDIA_FS_DIR);
            this.runtime.FS.writeFile(target, frameBytes);
          } finally {
            entry.busy = false;
          }
        }, "image/jpeg", 0.8);
      };

      video.addEventListener("loadeddata", captureFrame);
      video.addEventListener("error", () => {
        if (!relPath || !this.runtime) return;
        void this.loadFallbackAsset(relPath).then((data) => {
          if (!data || !this.runtime || !this.entries.has(id)) return;
          this.runtime.FS.mkdirTree(MEDIA_FS_DIR);
          this.runtime.FS.writeFile(`${MEDIA_FS_DIR}/${id}_fallback`, data);
        }).catch(() => {});
      });

      entry.timer = window.setInterval(() => {
        if (!video.paused && !video.ended) captureFrame();
      }, 66);
    }

    if (url) {
      element.src = url;
    } else if (lazyToLoad && relPath) {
      void lazyToLoad.load().then((bytes) => {
        if (!this.entries.has(id)) return;
        this.files[relPath] = bytes;
        this.lazyAssets?.delete(relPath);
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        entry.blobUrl = URL.createObjectURL(new Blob([copy], { type: mimeForPath(relPath) }));
        element.src = entry.blobUrl;
        if (element.dataset.qmlPlaying === "1") {
          void element.play().catch(() => {});
        }
      }).catch(() => {});
    }
    this.entries.set(id, entry);
    return entry;
  }

  private disposeEntry(id: string): void {
    const entry = this.entries.get(id);
    if (!entry) return;
    this.entries.delete(id);
    if (entry.timer !== undefined) window.clearInterval(entry.timer);
    entry.element.pause();
    entry.element.removeAttribute("src");
    entry.element.load();
    if (entry.blobUrl) URL.revokeObjectURL(entry.blobUrl);
  }
}
