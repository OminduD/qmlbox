# Master Prompt: Build `qml-web-viewer` (Interactive QML & SDDM WebAssembly Library)

Act as a Senior Systems & Frontend Architect. Build a complete, production-ready open-source TypeScript npm library and C++ Qt6 WebAssembly runtime called **`qml-web-viewer`** that allows developers and web platforms to render interactive QML files and full multi-file SDDM login themes inside a browser `<canvas>`.

---

## 1. Core Architectural Requirements

1. **Zero-Server Client Execution:** Everything runs 100% client-side in the browser using **Qt 6 for WebAssembly (Single-Threaded)** and **Emscripten's Virtual Filesystem (`FS`)**.
2. **Single-Threaded WASM Default:** Must NOT require `SharedArrayBuffer` or `COOP`/`COEP` HTTP headers so websites can host it anywhere (GitHub Pages, Vercel, Netlify, WordPress).
3. **4 Unified Input Loaders:** Convert all 4 input sources into a normalized `Record<string, Uint8Array>` virtual file map:
   - **Raw Code String:** Copy-pasted QML text (`fromCodeString`).
   - **Single `.qml` File:** Browser `File` upload (`fromSingleFile`).
   - **Folder / `.zip` Upload:** Multi-file SDDM theme directory via `webkitdirectory` or `.zip` archive using `fflate` (`fromFolderInput`, `fromZipFile`).
   - **GitHub Repository URL:** Fetch recursive repo trees and raw blobs directly via the GitHub REST API (`fromGitHubRepo`).
4. **SDDM Theme Compatibility Layer:**
   - Provide built-in mock context properties in QML: `sddm` (`hostName`, `canPowerOff`, `canReboot`, `login()`, `loginFailed()`, `loginSucceeded()`), `userModel`, `sessionModel`, and `config` (parsed from `theme.conf` INI files).
   - Provide pure-QML shim modules in `/wasm_shims` for common KDE Plasma imports (`org.kde.plasma.components` 2.0/3.0, `org.kde.plasma.core`) mapped to standard `QtQuick.Controls 2` so real-world SDDM themes do not crash on missing KDE C++ plugins.
5. **Performance & Memory Safety:**
   - Clean `/workspace/` in Emscripten `FS` and call `QQmlEngine::clearComponentCache()` before loading a new theme.
   - Cap `devicePixelRatio` (`maxPixelRatio` option, default `2.0`) and pause the Qt render loop when the tab is hidden (`visibilitychange`) or scrolled out of view (`IntersectionObserver`).

---

## 2. Project Directory Structure

Generate every file in this exact structure:

```text
qml-web-viewer/
├── .github/
│   └── workflows/
│       └── build-wasm.yml       # GitHub Actions CI using Qt6 WASM Docker image
├── cpp/
│   ├── CMakeLists.txt           # Minimal Qt6 build (Core, Gui, Qml, Quick, QuickControls2, Svg) with -Oz
│   ├── main.cpp                 # Emscripten bindings (loadMainQml, updateSddmMock, clearWorkspace)
│   ├── SandboxHost.qml          # Host viewport, SDDM mock context, Loader, and error overlay
│   └── shims/
│       └── org/kde/plasma/components/
│           ├── qmldir
│           ├── Button.qml
│           ├── TextField.qml
│           └── Label.qml
├── src/
│   ├── index.ts                 # Main QmlViewer class & public exports
│   ├── types.ts                 # TypeScript interfaces (QmlViewerOptions, SddmMockConfig, etc.)
│   ├── loaders.ts               # fromCodeString, fromSingleFile, fromFolderInput, fromZipFile, fromGitHubRepo
│   ├── sddmParser.ts            # INI parser for theme.conf & metadata.desktop MainScript resolver
│   └── wasmLoader.ts            # Dynamic loader for qtloader.js & .wasm binary with progress callbacks
├── example/
│   └── index.html               # Full playground demo (code editor, file/folder upload, GitHub URL input)
├── package.json                 # Configured with tsup/vite bundling, fflate dependency, and "files": ["dist", "wasm"]
└── tsconfig.json
```

---

## 3. Detailed Implementation Specs

### A. C++ & QML Runtime (`cpp/`)
- **`CMakeLists.txt`:** Link ONLY `Qt6::Core`, `Qt6::Gui`, `Qt6::Qml`, `Qt6::Quick`, `Qt6::QuickControls2`, and `Qt6::Svg`. Enable Embind (`-lembind`) and `-Oz` size optimization. Embed `SandboxHost.qml` and `shims/` into Qt resources (`qrc:/`).
- **`main.cpp`:**
  - Add `qrc:/shims` to `engine.addImportPath()`.
  - Expose `loadMainQml(std::string virtualPath)` via `EMSCRIPTEN_BINDINGS`: clears `engine->clearComponentCache()` and invokes `loadFromFile("file://" + virtualPath)` on `SandboxHost.qml`.
  - Expose `updateSddmConfig(std::string jsonConfig)` to update mock users, sessions, hostname, and `theme.conf` key-values at runtime.
  - Forward QML compilation/runtime warnings (`QQmlEngine::warnings`) back to a JavaScript error callback.
- **`SandboxHost.qml`:**
  - Define `property var sddm`, `property ListModel userModel`, `property ListModel sessionModel`, and `property var config: ({})`.
  - Use a `Loader` component (`id: themeLoader`) filling the viewport. Reset `source = ""` before setting the new `file:///workspace/...` URL.
  - Display a clean, dismissible error overlay if `themeLoader.status === Loader.Error`.

### B. TypeScript SDK (`src/`)
- **`QmlViewer` Class (`src/index.ts`):**
  - `constructor(options: QmlViewerOptions)` accepting `container: HTMLElement`, `wasmBaseUrl?: string`, `sddmConfig?: SddmMockConfig`, `maxPixelRatio?: number`, `onProgress?: (percent: number) => void`, and `onError?: (msg: string) => void`.
  - `async init(): Promise<void>`: Creates the `<canvas>`, injects `qtloader.js`, downloads `qml_engine.wasm` with fetch progress tracking, and initializes Emscripten `FS` with `/workspace`.
  - `async renderThemeFiles(files: Record<string, Uint8Array | string>, entryFile?: string): Promise<void>`:
    1. Recursively deletes old files inside `/workspace`.
    2. Parses `metadata.desktop` (to auto-detect `MainScript=`) and `theme.conf` (to pass INI properties into QML `config`).
    3. Writes all files to `/workspace/...` creating nested directories as needed.
    4. Calls `this.module.loadMainQml('/workspace/' + resolvedEntryFile)`.
  - `renderCode(qmlSource: string): Promise<void>`: Shorthand wrapper around `fromCodeString` + `renderThemeFiles`.
  - `destroy(): void`: Cleans up observers, event listeners, and the WebGL context.

### C. Example Web Platform (`example/index.html`)
- Create a clean, dark-mode split-screen web application showcasing all 4 input methods:
  1. Live QML code textarea with "Run" button + URL hash sharing (`#code=...`).
  2. Single `.qml` file picker.
  3. Full SDDM theme folder (`webkitdirectory`) & `.zip` drag-and-drop zone.
  4. GitHub repository URL input bar (with a sample SDDM theme preset button).

---

## 4. Output Instructions

Generate **complete, working, non-placeholder code** for every single file listed in the directory structure above, followed by step-by-step terminal commands to:
1. Build the C++ WebAssembly binary locally or via Docker.
2. Bundle the TypeScript npm package.
3. Run the interactive web playground locally.