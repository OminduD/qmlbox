# qmlbox

Render interactive Qt Quick QML files and multi-file SDDM login themes in a browser. The TypeScript SDK writes each preview's files to an in-memory filesystem, and a single-threaded Qt 6.8.3 WebAssembly runtime renders them onto a canvas without `SharedArrayBuffer` or cross-origin isolation (`COOP`/`COEP`) headers.

## Installation

```sh
npm install qmlbox
```

### Zero-Config Setup (Works Everywhere)

Out of the box, omitting `wasmBaseUrl` automatically loads the matching Qt WebAssembly runtime from jsDelivr (`https://cdn.jsdelivr.net/npm/qmlbox@<version>/wasm/`), so `new QmlViewer({ container })` works in **Next.js, Vite, Astro, SvelteKit, Nuxt, or plain HTML** without copying any files.

### Self-Hosted Runtime (No Manual `cp` Needed)

If you prefer serving the ~22 MB Qt WebAssembly runtime from your own origin instead of the CDN:

- **Vite (`qmlbox/vite`):** Add the plugin to `vite.config.ts` / `vite.config.js`. It serves `node_modules/qmlbox/wasm/` at `/qml-runtime/` in dev/preview, emits the files into `dist/qml-runtime/` on build, and wires `QmlViewer` automatically:

  ```ts
  import { defineConfig } from "vite";
  import { qmlbox } from "qmlbox/vite";

  export default defineConfig({
    plugins: [qmlbox()],
  });
  ```

- **Next.js (`qmlbox/next`):** Wrap your config in `next.config.mjs` / `next.config.ts`. It syncs the runtime into `public/qml-runtime/` (working with Turbopack, Webpack, and `output: "export"`), sets the `application/wasm` header, and wires `QmlViewer` automatically:

  ```js
  import { withQmlbox } from "qmlbox/next";

  export default withQmlbox({
    // your existing Next.js config
  });
  ```

- **Any other framework / custom server:** Run the cross-platform CLI helper (for example in a `"postinstall"` script) or pass `wasmBaseUrl`:
  ```sh
  npx qmlbox public/qml-runtime
  ```
  Then pass `wasmBaseUrl: "/qml-runtime/"` (with `.wasm` served as `application/wasm`; `COOP`/`COEP` headers are **not** required).

## Quick Start

Give the mount element an explicit width and height, initialize `QmlViewer` in browser code, and call `renderCode()` or `renderThemeFiles()`.

```html
<div id="preview" style="width: 100%; height: 480px"></div>
```

```ts
import { QmlViewer, fromGitHubRepo } from "qmlbox";

const viewer = new QmlViewer({
  container: document.querySelector<HTMLElement>("#preview")!,
  // Optional: auto-resolved via qmlbox/vite, qmlbox/next, or jsDelivr CDN
  // wasmBaseUrl: "/qml-runtime/",
  qmlVersion: "auto", // "auto" | "6.8" | "2.15" | "2.12" | "2.0"
  onProgress: (percent) => console.log(`Qt runtime: ${percent}%`),
  onError: (message) => console.warn(message),
  sddmConfig: {
    hostName: "preview",
    users: [{ name: "demo", realName: "Demo User" }],
    sessions: [
      { name: "Wayland", file: "wayland.desktop", type: "wayland" },
      { name: "X11", file: "x11.desktop", type: "x11" },
    ],
    loginSucceeds: true,
  },
});

// Render inline QML
await viewer.renderCode(`
  import QtQuick
  import QtQuick.Controls

  Rectangle {
    color: "#172133"
    Button {
      anchors.centerIn: parent
      text: "Hello, " + userModel.lastUser
      onClicked: sddm.login(userModel.lastUser, "", sessionModel.lastIndex)
    }
  }
`);

// Or load and render a multi-file SDDM theme from GitHub
const files = await fromGitHubRepo(
  "https://github.com/sddm/sddm/tree/develop/data/themes/maldives",
  { ref: "develop", subdirectory: "data/themes/maldives" },
);
await viewer.renderThemeFiles(files);

// Clean up when unmounting
viewer.destroy();
```

> **Framework / SSR note (Next.js, React, Vue):** `QmlViewer` creates an `<iframe>` and loads WebAssembly in the browser. Instantiate it inside client-only code (such as `useEffect` in React) and call `viewer.destroy()` in the cleanup callback.

## API Overview

### `new QmlViewer(options)`

| Option          | Type                        | Default                                             | Description                                                                            |
| --------------- | --------------------------- | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `container`     | `HTMLElement`               | required                                            | Container element that hosts the viewer `<iframe>`. Must have non-zero size.           |
| `wasmBaseUrl`   | `string`                    | auto (`qmlbox/vite` / `qmlbox/next` / jsDelivr CDN) | Base URL containing `qtloader.js`, `qml_engine.js`, and `qml_engine.wasm`.             |
| `qmlVersion`    | `QmlVersion`                | `"auto"`                                            | Target QML import version (`"auto"`, `"6.8"`, `"6"`, `"2.15"`, `"2.12"`, `"2.0"`).     |
| `sddmConfig`    | `SddmMockConfig`            | default mock user/sessions                          | Mock `sddm`, `userModel`, `sessionModel`, and `config` values.                         |
| `maxPixelRatio` | `number`                    | `2`                                                 | Upper bound for `devicePixelRatio` inside the preview frame.                           |
| `showWarnings`  | `boolean`                   | `true`                                              | Forward non-fatal QML runtime warnings (such as missing optional images) to `onError`. |
| `onProgress`    | `(percent: number) => void` | -                                                   | Download/compilation progress callback (`0`–`100`).                                    |
| `onError`       | `(message: string) => void` | -                                                   | Receives QML compile/runtime warnings and load errors.                                 |

### Viewer Methods

- `viewer.init(): Promise<void>` - Pre-loads the Qt WebAssembly runtime (called automatically on first render).
- `viewer.renderCode(qmlSource, qmlVersion?): Promise<void>` - Renders a standalone QML string as `Main.qml`.
- `viewer.renderThemeFiles(files, entryOrOptions?): Promise<void>` - Renders a multi-file theme map (`Record<string, Uint8Array | string>`). Accepts either an explicit entry filename string or `{ entryFile?, qmlVersion? }`.
- `viewer.setQmlVersion(version)` / `viewer.getQmlVersion()` - Gets or updates the default `QmlVersion` used on subsequent renders.
- `viewer.setShowWarnings(show)` / `viewer.getShowWarnings()` - Shows or hides non-fatal QML runtime warnings passed to `onError`.
- `viewer.setSddmConfig(config)` - Updates mock users, sessions, power capabilities, config overrides, and login outcome.
- `viewer.destroy(): void` - Shuts down the Qt runtime and removes the preview `<iframe>`.

### Input Loaders

| Input                          | Loader                                | Notes                                                                                                                         |
| ------------------------------ | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| QML text                       | `fromCodeString(source)`              | Creates `{ "Main.qml": Uint8Array }`.                                                                                         |
| Single `.qml` file             | `await fromSingleFile(file)`          | Reads a browser `File`.                                                                                                       |
| Folder picker                  | `await fromFolderInput(input.files)`  | Strips a shared root folder from `<input webkitdirectory>`.                                                                   |
| ZIP archive                    | `await fromZipFile(file)`             | Unpacks up to 4,096 files / 128 MiB with `fflate`.                                                                            |
| GitHub repository / folder URL | `await fromGitHubRepo(url, options?)` | Reads the Git tree and downloads public blobs from `raw.githubusercontent.com` (pass `{ ref, subdirectory, token, signal }`). |

### SDDM Theme Resolution & Helpers

- `renderThemeFiles()` reads `metadata.desktop` (`MainScript` and `ConfigFile`), defaulting to `Main.qml` and `theme.conf` (or the first `.conf` file found if the declared `ConfigFile` is missing), merges `<config>.user`, and applies `sddmConfig.config` overrides.
- `parseIni` and `parseThemeConfig` are exported for parsing `.conf` / `.desktop` files directly.
- `SUPPORTED_QML_VERSIONS` and `transformQmlImports(source, version)` are exported for inspecting or rewriting QML import versions.

## Supported Qt Modules, QML Versions & Shims

The runtime is built on **Qt 6.8.3** (`wasm_singlethread`) and supports:

- **Qt modules:** `QtQuick`, `QtQuick.Window`, `QtQuick.Controls` (`Basic` style), `QtQuick.Layouts`, `QtQuick.Shapes`, `QtQuick.Effects`, `QtQml.Models`, `QtQml.WorkerScript`, and SVG image support (`Qt6::QSvgPlugin`).
- **QML versions:** Choose `"auto"` to preserve a file's existing imports (Qt 6 unversioned or QtQuick `2.x`), `"6.8"`/`"6"` to normalize standard Qt imports to unversioned Qt 6 / `Qt5Compat.GraphicalEffects`, or `"2.15"` / `"2.12"` / `"2.0"` to target QtQuick `2.x` module versions.
- **Bundled shims & SDDM mocks:**
  - Mock SDDM globals: `sddm`, `userModel`, `sessionModel`, `config`, `keyboard`, `screenModel`, and `primaryScreen`.
  - `SddmComponents 2.0`
  - `org.kde.plasma.components` (`2.0` / `3.0`: `Button`, `TextField`, `Label`) and `org.kde.plasma.core` (`2.0`: `Theme`, `Units`, `IconItem`)
  - `Qt5Compat.GraphicalEffects` & `QtGraphicalEffects` (`FastBlur`, `GaussianBlur`, `ColorOverlay`, `DropShadow`, `Glow`, `OpacityMask`, `ThresholdMask`, `BrightnessContrast`, `Desaturate`, `Colorize`, `HueSaturation`, `LinearGradient`, `RadialGradient`, `RectangularGlow`)
  - `QtMultimedia` (`MediaPlayer`, `VideoOutput`, `AudioOutput`, `MediaDevices` - renders image/GIF backgrounds and safely stubs video containers without crashing)
  - `QtQuick.VirtualKeyboard` (`InputPanel` on-screen keyboard)

## Building from Source

Use Node.js 22 or later for the TypeScript SDK and playground.

### 1. Build the Qt WebAssembly runtime

```sh
docker buildx build --platform linux/amd64 --output type=local,dest=wasm .
```

For a local build without Docker, install Qt **6.8.3** (`gcc_64` and `wasm_singlethread`), CMake, Ninja, and Emscripten **3.1.56** ([Qt for WebAssembly docs](https://doc.qt.io/qt-6.8/wasm.html)):

```sh
/path/to/Qt/6.8.3/wasm_singlethread/bin/qt-cmake \
  -S cpp -B build/wasm -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DQT_HOST_PATH=/path/to/Qt/6.8.3/gcc_64
cmake --build build/wasm
cmake --install build/wasm --prefix "$PWD/wasm"
```

### 2. Build and run locally

```sh
npm ci
npm run typecheck
npm run build
npm run dev
```

Open `http://localhost:5173/example/` to use the local playground.

## License

This project is licensed under **GPL-3.0-only**. The Qt WebAssembly platform plugin is available under GPL-3.0-only or a Qt commercial license. Bundled SDDM QML components retain their original MIT notices. [Qt 6.8.3 sources](https://download.qt.io/archive/qt/6.8/6.8.3/single/) · [SDDM sources](https://github.com/sddm/sddm)
