import {
  QmlViewer,
  fromFolderInput,
  fromGitHubRepo,
  fromSingleFile,
  fromZipFile,
  transformQmlImports,
  type QmlScaleMode,
  type QmlVersion,
  type SddmMockConfig,
  type ThemeFiles,
} from "qmlbox";
import { QML_PRESETS } from "./presets";

interface SakugaButtonElement extends HTMLElement {
  disabled: boolean;
  done(hold?: number): void;
  impact(): void;
}

interface SakugaToggleElement extends HTMLElement {
  checked: boolean;
  flip(): void;
}

interface SakugaSliderElement extends HTMLElement {
  value: string;
  valueAsNumber: number;
}

interface SakugaCheckboxElement extends HTMLElement {
  checked: boolean;
}

interface SakugaRadioElement extends HTMLElement {
  value: string;
}

interface SakugaInputElement extends HTMLElement {
  value: string;
}

interface SakugaTabsElement extends HTMLElement {
  selected: number;
  value: string;
}

interface SakugaProgressElement extends HTMLElement {
  value: number;
  done: boolean;
  set(n: number, instant?: boolean): void;
  reset(): void;
}

interface SakugaRatingElement extends HTMLElement {
  value: number;
}

interface SakugaToastElement extends HTMLElement {
  open: boolean;
  show(text?: string): void;
  hide(): void;
}

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

// Elements
const viewportStage = byId<HTMLElement>("viewport-stage");
const viewportLoader = byId<HTMLElement>("viewport-loader");
const qmlLoadProgress = byId<SakugaProgressElement>("qml-load-progress");
const loaderCaption = byId<HTMLElement>("loader-caption");
const siteToast = byId<SakugaToastElement>("site-toast");
const headerTryBtn = byId<SakugaButtonElement>("header-try-btn");
const heroBootBtn = byId<SakugaButtonElement>("hero-boot-btn");
const heroSddmBtn = byId<SakugaButtonElement>("hero-sddm-btn");

const pipelineTabs = byId<SakugaTabsElement>("pipeline-tabs");
const pipelineVersionRadio = byId<SakugaRadioElement>("pipeline-version-radio");
const rewriteVerBadge = byId<HTMLElement>("rewrite-ver-badge");
const liveTransformOutput = byId<HTMLElement>("live-transform-output");

const studioTabs = byId<SakugaTabsElement>("studio-tabs");
const qmlEditor = byId<HTMLTextAreaElement>("qml-editor");
const qmlEditorGutter = byId<HTMLElement>("qml-editor-gutter");
const editorMeta = byId<HTMLElement>("editor-meta");
const studioVersionRadio = byId<SakugaRadioElement>("studio-version-radio");
const studioTransformedCode = byId<HTMLElement>("studio-transformed-code");
const runQmlBtn = byId<SakugaButtonElement>("run-qml-btn");
const resetQmlBtn = byId<SakugaButtonElement>("reset-qml-btn");

const sddmHostInput = byId<SakugaInputElement>("sddm-host-input");
const sddmLoginToggle = byId<SakugaToggleElement>("sddm-login-toggle");
const capPoweroff = byId<SakugaCheckboxElement>("cap-poweroff");
const capReboot = byId<SakugaCheckboxElement>("cap-reboot");
const capSuspend = byId<SakugaCheckboxElement>("cap-suspend");
const sddmDimSlider = byId<SakugaSliderElement>("sddm-dim-slider");
const applySddmBtn = byId<SakugaButtonElement>("apply-sddm-btn");
const loadSddmDemoBtn = byId<SakugaButtonElement>("load-sddm-demo-btn");

const singleFileInput = byId<HTMLInputElement>("single-file-input");
const folderInput = byId<HTMLInputElement>("folder-input");
const zipInput = byId<HTMLInputElement>("zip-input");
const zipDropZone = byId<HTMLElement>("zip-drop-zone");
const githubUrlInput = byId<SakugaInputElement>("github-url-input");
const entryFileInput = byId<SakugaInputElement>("entry-file-input");
const githubLoadBtn = byId<SakugaButtonElement>("github-load-btn");

const scaleModeRadio = byId<SakugaRadioElement>("scale-mode-radio");
const warningsToggle = byId<SakugaToggleElement>("warnings-toggle");
const maxDprSlider = byId<SakugaSliderElement>("max-dpr-slider");
const rebootEngineBtn = byId<SakugaButtonElement>("reboot-engine-btn");
const engineRebootNote = byId<HTMLElement>("engine-reboot-note");

const viewportEl = byId<HTMLElement>("viewport");
const viewerStatusEl = byId<HTMLOutputElement>("viewer-status");
const diagnosticsEl = byId<HTMLDetailsElement>("diagnostics");
const diagnosticsLogEl = byId<HTMLPreElement>("diagnostics-log");
const demoRating = byId<SakugaRatingElement>("demo-rating");
const ratingFeedback = byId<HTMLElement>("rating-feedback");

// 1. Accessible Copy Buttons via Invoker Commands (+ fallback for older browsers)
const copyTimers = new WeakMap<Element, number>();
let lastCopyAnnouncement = "";

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const field = Object.assign(document.createElement("textarea"), { value: text });
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

function reportCopy(button: HTMLButtonElement, ok: boolean): void {
  const tip = button.nextElementSibling as HTMLElement | null;
  window.clearTimeout(copyTimers.get(button));
  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");

  let message = ok ? "Copied" : "Copy failed";
  if (message === lastCopyAnnouncement) message += "\u00A0";
  lastCopyAnnouncement = message;

  if (tip) tip.textContent = "";
  void button.offsetWidth;
  button.setAttribute(ok ? "data-copied" : "data-failed", "");
  requestAnimationFrame(() => {
    if (tip) tip.textContent = message;
  });

  if (ok) siteToast.show("Copied!");

  copyTimers.set(
    button,
    window.setTimeout(() => {
      button.removeAttribute("data-copied");
      button.removeAttribute("data-failed");
      if (tip) tip.textContent = "";
    }, 2000),
  );
}

async function copyTargetText(button: HTMLButtonElement, target: HTMLElement): Promise<void> {
  const text = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    ? target.value
    : target.innerText.trim();
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
    reportCopy(button, true);
  } catch {
    reportCopy(button, legacyCopy(text));
  }
}

interface CommandEventLike extends Event {
  command: string;
  source: Element | null;
}

document.addEventListener(
  "command",
  (event) => {
    const cmdEvent = event as CommandEventLike;
    if (!cmdEvent.command.startsWith("--copy")) return;
    if (cmdEvent.source instanceof HTMLButtonElement && event.target instanceof HTMLElement) {
      void copyTargetText(cmdEvent.source, event.target);
    }
  },
  true,
);

if (!("CommandEvent" in window)) {
  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>('button[command^="--copy"]');
    if (!button) return;
    const targetId = button.getAttribute("commandfor");
    const target = targetId ? document.getElementById(targetId) : null;
    if (target) void copyTargetText(button, target);
  });
}

// 2. Pipeline Stage Tabs + Interactive transformQmlImports() Explainer
const pipelinePanels: Record<string, HTMLElement> = {
  load: byId("stage-load"),
  rewrite: byId("stage-rewrite"),
  shims: byId("stage-shims"),
  wasm: byId("stage-wasm"),
};

function showPipelineStage(stage: string): void {
  for (const [key, panel] of Object.entries(pipelinePanels)) {
    panel.hidden = key !== stage;
  }
}

pipelineTabs.addEventListener("change", (event) => {
  const detail = (event as CustomEvent<{ value: string }>).detail;
  showPipelineStage(detail.value);
});

const TRANSFORM_SAMPLE = `import QtQuick 2.12
import QtQuick.Controls 1.4
import QtGraphicalEffects 1.0

Rectangle {
    FontLoader { id: titleFont; name: "Nunito" }
    RegExpValidator { regExp: /[A-Z0-9]+/ }
    ExclusiveGroup { id: choices }
    property string hint: VirtualKeyboardSettings.styleName
    property url bg: Qt.resolvedUrl(config.background)
}`;

function updatePipelineTransformPreview(): void {
  const ver = (pipelineVersionRadio.value || "6.8") as QmlVersion;
  rewriteVerBadge.textContent = ver;
  liveTransformOutput.textContent = transformQmlImports(TRANSFORM_SAMPLE, ver);
}

pipelineVersionRadio.addEventListener("change", updatePipelineTransformPreview);

// 3. Studio Tabs
const studioPanels: Record<string, HTMLElement> = {
  code: byId("studio-code"),
  sddm: byId("studio-sddm"),
  files: byId("studio-files"),
  engine: byId("studio-engine"),
};

function showStudioTab(tabKey: string): void {
  for (const [key, panel] of Object.entries(studioPanels)) {
    panel.hidden = key !== tabKey;
  }
}

studioTabs.addEventListener("change", (event) => {
  const detail = (event as CustomEvent<{ value: string }>).detail;
  showStudioTab(detail.value);
});

// 4. QML Loading Progress Bar (mounted ONLY until the active QML file finishes loading)
let loadToken = 0;
let hideLoaderTimer: number | undefined;
let runtimeReady = false;

function showLoadProgress(label: string, initialProgress = 0.08): number {
  const token = ++loadToken;
  window.clearTimeout(hideLoaderTimer);
  if (!viewportLoader.isConnected) {
    viewportStage.append(viewportLoader);
  }
  loaderCaption.textContent = label;
  qmlLoadProgress.reset();
  qmlLoadProgress.set(initialProgress, true);
  return token;
}

function detachLoadProgress(): void {
  window.clearTimeout(hideLoaderTimer);
  if (viewportLoader.isConnected) {
    // Disconnecting removes sakuga-progress's canvas persist layer so zero residual art stays on screen.
    viewportLoader.remove();
  }
}

function finishLoadProgress(token: number): void {
  if (token !== loadToken || !viewportLoader.isConnected) return;
  loaderCaption.textContent = "QML loaded!";
  qmlLoadProgress.set(1);

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finishNow = () => {
    if (token === loadToken) detachLoadProgress();
  };

  if (reduced) {
    finishNow();
    return;
  }

  const onDone = () => {
    if (token !== loadToken) return;
    hideLoaderTimer = window.setTimeout(finishNow, 380);
  };

  if (qmlLoadProgress.done) {
    onDone();
  } else {
    qmlLoadProgress.addEventListener("sakuga:done", onDone, { once: true });
    // Safety fallback if the progress bar is scrolled far off-screen when 1.0 arrives
    hideLoaderTimer = window.setTimeout(finishNow, 2200);
  }
}

// 5. QmlViewer Runtime & Live Studio Controls
let activePresetKey = "preview";
let viewer: QmlViewer | undefined;
let lastThemeFiles: ThemeFiles | undefined;
let activeController: AbortController | undefined;

function readSddmConfig(): SddmMockConfig {
  const dim = (sddmDimSlider.valueAsNumber / 100).toFixed(2);
  return {
    hostName: sddmHostInput.value.trim() || "qml-preview",
    loginSucceeds: sddmLoginToggle.checked,
    canPowerOff: capPoweroff.checked,
    canReboot: capReboot.checked,
    canSuspend: capSuspend.checked,
    canHibernate: false,
    canHybridSleep: false,
    canSwitchUser: false,
    users: [
      { name: "demo", realName: "Demo User", uid: 1000 },
      { name: "guest", realName: "Guest Session", uid: 1001 },
    ],
    sessions: [
      { name: "Wayland", file: "wayland.desktop", type: "wayland" },
      { name: "Plasma", file: "plasma.desktop", type: "wayland" },
      { name: "X11", file: "x11.desktop", type: "x11" },
    ],
    config: {
      DimBackground: dim,
      HeaderText: "qmlbox Preview",
    },
  };
}

function setStatus(text: string, isError = false): void {
  viewerStatusEl.textContent = text;
  viewerStatusEl.toggleAttribute("data-error", isError);
}

function appendDiagnostic(message: string): void {
  diagnosticsEl.hidden = false;
  diagnosticsEl.open = true;
  diagnosticsLogEl.textContent += (diagnosticsLogEl.textContent ? "\n" : "") + message;
}

function updateStudioTransformPreview(): void {
  const ver = (studioVersionRadio.value || "auto") as QmlVersion;
  studioTransformedCode.textContent = transformQmlImports(qmlEditor.value, ver);
}

function createViewer(): QmlViewer {
  viewer?.destroy();
  runtimeReady = false;

  viewer = new QmlViewer({
    container: viewportEl,
    wasmBaseUrl: `${import.meta.env.BASE_URL}qml-runtime/`,
    qmlVersion: (studioVersionRadio.value || "auto") as QmlVersion,
    scaleMode: (scaleModeRadio.value || "auto") as QmlScaleMode,
    maxPixelRatio: maxDprSlider.valueAsNumber || 2,
    showWarnings: warningsToggle.checked,
    sddmConfig: readSddmConfig(),
    onProgress(percent) {
      if (percent < 100) {
        setStatus(`Loading Qt… ${percent}%`);
        if (viewportLoader.isConnected) {
          loaderCaption.textContent = `Loading Qt 6.8.3 runtime… ${percent}%`;
          qmlLoadProgress.set(Math.min(0.85, (percent / 100) * 0.85));
        }
      } else {
        runtimeReady = true;
        if (viewportLoader.isConnected) {
          loaderCaption.textContent = "Mounting QML scene…";
          qmlLoadProgress.set(0.92);
        }
      }
    },
    onError: appendDiagnostic,
  });

  return viewer;
}

async function runViewerTask(
  label: string,
  task: (signal: AbortSignal, instance: QmlViewer) => Promise<void>,
  triggerBtn?: SakugaButtonElement,
): Promise<void> {
  activeController?.abort();
  const controller = activeController = new AbortController();
  diagnosticsEl.hidden = true;
  diagnosticsLogEl.textContent = "";
  setStatus(label);

  const token = showLoadProgress(label, runtimeReady ? 0.25 : 0.05);
  const instance = viewer ?? createViewer();
  try {
    await task(controller.signal, instance);
    if (!controller.signal.aborted) {
      setStatus("Preview ready");
      finishLoadProgress(token);
      triggerBtn?.done();
    }
  } catch (error) {
    if (!controller.signal.aborted) {
      detachLoadProgress();
      const msg = error instanceof Error ? error.message : String(error);
      setStatus(msg, true);
      appendDiagnostic(msg);
    }
  }
}

function renderCurrentEditor(triggerBtn?: SakugaButtonElement): Promise<void> {
  lastThemeFiles = undefined;
  updateStudioTransformPreview();
  const ver = (studioVersionRadio.value || "auto") as QmlVersion;
  return runViewerTask("Loading QML…", (_, instance) => instance.renderCode(qmlEditor.value, ver), triggerBtn);
}

function renderLoadedFiles(label: string, filesLoader: (signal: AbortSignal) => Promise<ThemeFiles>, triggerBtn?: SakugaButtonElement): Promise<void> {
  return runViewerTask(label, async (signal, instance) => {
    const files = await filesLoader(signal);
    if (signal.aborted) return;
    lastThemeFiles = files;
    if (viewportLoader.isConnected) {
      loaderCaption.textContent = "Mounting QML files…";
      qmlLoadProgress.set(0.75);
    }
    const ver = (studioVersionRadio.value || "auto") as QmlVersion;
    const entryFile = entryFileInput.value.trim() || undefined;
    await instance.renderThemeFiles(files, { entryFile, qmlVersion: ver });
  }, triggerBtn);
}

function syncEditorChrome(): void {
  const lineCount = qmlEditor.value ? qmlEditor.value.split("\n").length : 1;
  qmlEditorGutter.textContent = Array.from({ length: lineCount }, (_, i) => i + 1).join("\n");
  qmlEditorGutter.scrollTop = qmlEditor.scrollTop;
  editorMeta.textContent = `${lineCount} lines · Ctrl+Enter`;
}

// Presets wiring
const presetButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-preset]")];
function selectPreset(key: string, shouldRender = true): void {
  const preset = QML_PRESETS[key] ?? QML_PRESETS.preview!;
  activePresetKey = preset.id;
  qmlEditor.value = preset.source;
  studioVersionRadio.value = preset.version;
  for (const btn of presetButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.preset === preset.id));
  }
  syncEditorChrome();
  updateStudioTransformPreview();
  if (shouldRender) void renderCurrentEditor(runQmlBtn);
}

for (const btn of presetButtons) {
  btn.addEventListener("click", () => {
    if (btn.dataset.preset) selectPreset(btn.dataset.preset, true);
  });
}

qmlEditor.addEventListener("input", () => {
  syncEditorChrome();
  updateStudioTransformPreview();
});
qmlEditor.addEventListener("scroll", () => {
  qmlEditorGutter.scrollTop = qmlEditor.scrollTop;
});
qmlEditor.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    void renderCurrentEditor(runQmlBtn);
  }
});

runQmlBtn.addEventListener("click", () => void renderCurrentEditor(runQmlBtn));
resetQmlBtn.addEventListener("click", () => {
  selectPreset(activePresetKey, true);
  siteToast.show("Preset reset!");
});

studioVersionRadio.addEventListener("change", () => {
  const ver = (studioVersionRadio.value || "auto") as QmlVersion;
  viewer?.setQmlVersion(ver);
  updateStudioTransformPreview();
  if (lastThemeFiles) {
    void runViewerTask("Loading theme…", (_, instance) =>
      instance.renderThemeFiles(lastThemeFiles!, {
        entryFile: entryFileInput.value.trim() || undefined,
        qmlVersion: ver,
      }),
    );
  } else {
    void renderCurrentEditor();
  }
});

// SDDM Mock Controls
function syncSddmLive(notify = false): void {
  try {
    viewer?.setSddmConfig(readSddmConfig());
    if (notify) siteToast.show("SDDM updated!");
  } catch (error) {
    setStatus(error instanceof Error ? error.message : String(error), true);
  }
}

sddmHostInput.addEventListener("input", () => syncSddmLive(false));
sddmLoginToggle.addEventListener("change", () => syncSddmLive(true));
capPoweroff.addEventListener("change", () => syncSddmLive(false));
capReboot.addEventListener("change", () => syncSddmLive(false));
capSuspend.addEventListener("change", () => syncSddmLive(false));
sddmDimSlider.addEventListener("change", () => syncSddmLive(true));
applySddmBtn.addEventListener("click", () => {
  syncSddmLive(true);
  applySddmBtn.done();
});

loadSddmDemoBtn.addEventListener("click", () => {
  studioTabs.selected = 0;
  showStudioTab("code");
  selectPreset("sddm", true);
});

// File / ZIP / GitHub Loaders
singleFileInput.addEventListener("change", () => {
  const file = singleFileInput.files?.[0];
  singleFileInput.value = "";
  if (file) void renderLoadedFiles("Loading QML file…", () => fromSingleFile(file));
});

folderInput.addEventListener("change", () => {
  const files = Array.from(folderInput.files ?? []);
  folderInput.value = "";
  if (files.length) void renderLoadedFiles("Loading theme folder…", () => fromFolderInput(files));
});

zipInput.addEventListener("change", () => {
  const file = zipInput.files?.[0];
  zipInput.value = "";
  if (file) void renderLoadedFiles("Unpacking ZIP…", () => fromZipFile(file));
});

zipDropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  zipDropZone.setAttribute("data-dragging", "");
});
zipDropZone.addEventListener("dragleave", (event) => {
  if (!zipDropZone.contains(event.relatedTarget as Node | null)) {
    zipDropZone.removeAttribute("data-dragging");
  }
});
zipDropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  zipDropZone.removeAttribute("data-dragging");
  const file = event.dataTransfer?.files[0];
  if (file) void renderLoadedFiles("Unpacking ZIP…", () => fromZipFile(file));
});

githubLoadBtn.addEventListener("click", () => {
  const url = githubUrlInput.value.trim();
  if (!url) {
    setStatus("Enter a GitHub repository URL", true);
    siteToast.show("Paste a GitHub repo URL first");
    return;
  }
  void renderLoadedFiles("Fetching GitHub theme…", (signal) => fromGitHubRepo(url, { signal }), githubLoadBtn);
});

// Engine options
scaleModeRadio.addEventListener("change", () => {
  viewer?.setScaleMode((scaleModeRadio.value || "auto") as QmlScaleMode);
  siteToast.show(`scaleMode: ${scaleModeRadio.value}`);
});

warningsToggle.addEventListener("change", () => {
  viewer?.setShowWarnings(warningsToggle.checked);
  if (!warningsToggle.checked) {
    diagnosticsEl.hidden = true;
    diagnosticsLogEl.textContent = "";
  }
});

maxDprSlider.addEventListener("change", () => {
  engineRebootNote.textContent = `Reboot to apply ${maxDprSlider.value}x`;
  siteToast.show("Reboot Wasm Engine to apply");
});

rebootEngineBtn.addEventListener("click", () => {
  engineRebootNote.textContent = "";
  createViewer();
  if (lastThemeFiles) {
    void runViewerTask("Loading theme…", (_, instance) =>
      instance.renderThemeFiles(lastThemeFiles!, {
        entryFile: entryFileInput.value.trim() || undefined,
        qmlVersion: (studioVersionRadio.value || "auto") as QmlVersion,
      }),
    );
  } else {
    void renderCurrentEditor();
  }
  siteToast.show("Rebooting Qt…");
});

// Hero & Header CTAs
function jumpToStudio(): void {
  byId("playground").scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
  });
}

headerTryBtn.addEventListener("click", () => {
  jumpToStudio();
  void renderCurrentEditor(headerTryBtn);
});

heroBootBtn.addEventListener("click", () => {
  jumpToStudio();
  void renderCurrentEditor(heroBootBtn);
});

heroSddmBtn.addEventListener("click", () => {
  jumpToStudio();
  studioTabs.selected = 0;
  showStudioTab("code");
  selectPreset("sddm", true);
});

demoRating.addEventListener("change", () => {
  const stars = demoRating.value;
  if (stars === 0) {
    ratingFeedback.textContent = "Rating cleared — pick 1–5 stars";
  } else if (stars === 5) {
    ratingFeedback.textContent = "5/5 — Impact burst unlocked!";
    siteToast.show("5★ Review!");
  } else {
    ratingFeedback.textContent = `Rated ${stars}/5 stars`;
  }
});

function startApp(): void {
  updatePipelineTransformPreview();
  selectPreset("preview", false);
  createViewer();
  void renderCurrentEditor(runQmlBtn);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", startApp, { once: true });
} else {
  startApp();
}
