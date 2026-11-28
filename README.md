# qml-web-viewer

Render interactive Qt Quick QML files and multi-file SDDM login themes in a browser. The TypeScript SDK writes each preview's files to an in-memory filesystem. A single-threaded Qt 6 WebAssembly runtime renders them onto a canvas without `SharedArrayBuffer` or cross-origin isolation headers.

## Build and run

Use Node.js 22 or later for the development tools.

### 1. Build the Qt WebAssembly runtime

Run this Docker Buildx command from the repository root.

```sh
docker buildx build --platform linux/amd64 --output type=local,dest=wasm .
```

For a local build, install the Qt **6.8.3** desktop and `wasm_singlethread` kits, CMake, Ninja, and the Emscripten SDK. Qt 6.8 uses Emscripten **3.1.56**. [Qt for WebAssembly toolchain documentation](https://doc.qt.io/qt-6.8/ja/wasm.html)

```sh
cd /path/to/emsdk
./emsdk install 3.1.56
./emsdk activate 3.1.56
source ./emsdk_env.sh
cd /path/to/qml-web-viewer

/path/to/Qt/6.8.3/wasm_singlethread/bin/qt-cmake \
  -S cpp -B build/wasm -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build/wasm
cmake --install build/wasm --prefix "$PWD/wasm"
```

Both builds put `qtloader.js`, `qml_engine.js`, and `qml_engine.wasm` in `wasm/`. The GitHub Actions workflow builds the same runtime, runs a Chromium smoke test, and uploads the runtime and npm tarball.

### 2. Build the npm package

```sh
npm ci
npm run typecheck
npm run build
npm pack
```

`npm run build` emits ESM, CommonJS, and declarations in `dist/`. `npm pack` also checks the WebAssembly artifacts and includes them in `qml-web-viewer-0.1.0.tgz`. To install the local package in another project, run `npm install /path/to/qml-web-viewer-0.1.0.tgz`.

### 3. Start the playground

```sh
npm run dev
```

Open [the local playground](http://localhost:5173/example/) at the URL shown by Vite. You can edit QML, share it through a URL fragment, open a single file, upload a folder or ZIP, or load a GitHub theme. The GitHub picker includes [SDDM's Maldives theme](https://github.com/sddm/sddm/tree/develop/data/themes/maldives).

## Embed a viewer

Copy the installed package's three `wasm/` files to a directory your site serves as static assets. Set `wasmBaseUrl` to that directory, or serve the files at `./wasm/` relative to the page. Give the container a width and height. Use a WebGL-capable browser and serve `.wasm` as `application/wasm`. If the runtime is on a separate origin, allow the page's origin to fetch the WebAssembly file.

```html
<div id="preview" style="width: 100%; height: 420px"></div>
```

```ts
import { QmlViewer, fromGitHubRepo } from "qml-web-viewer";

const viewer = new QmlViewer({
  container: document.querySelector<HTMLElement>("#preview")!,
  wasmBaseUrl: "/qml-runtime/",
  onProgress: (percent) => console.log(`Qt: ${percent}%`),
  onError: (message) => console.warn(message),
  sddmConfig: {
    hostName: "preview",
    users: [{ name: "demo", realName: "Demo User" }],
    loginSucceeds: true,
  },
});

await viewer.init();
await viewer.renderCode(`
  import QtQuick
  import QtQuick.Controls

  Rectangle {
    color: "#172133"
    Button {
      anchors.centerIn: parent
      text: "Press me"
      onClicked: text = "Hello, " + userModel.lastUser
    }
  }
`);

const files = await fromGitHubRepo(
  "https://github.com/sddm/sddm/tree/develop/data/themes/maldives",
  { ref: "develop", subdirectory: "data/themes/maldives" },
);
await viewer.renderThemeFiles(files);

// Call when removing the preview from your application.
viewer.destroy();
```

The render methods also initialize the runtime on first use. Call `setSddmConfig()` to change the mock users, sessions, power capabilities, and login outcome for the current preview. `maxPixelRatio` defaults to 2. The viewer owns a frame containing Qt's canvas and pauses scene rendering when it is offscreen or the document is hidden.

## Inputs and compatibility

| Input | Loader |
| --- | --- |
| QML text | `fromCodeString(source)` |
| Browser QML file | `await fromSingleFile(file)` |
| Folder picker | `await fromFolderInput(input.files)` |
| ZIP archive | `await fromZipFile(file)` |
| GitHub repository or folder URL | `await fromGitHubRepo(url, options)` |

Each loader returns a relative-path file map. Pass that map to `renderThemeFiles(files, entryFile?)`. An explicit entry file takes precedence over `metadata.desktop` and its `MainScript`. The SDK also reads `ConfigFile` from the metadata, defaulting to `theme.conf`, and merges the corresponding `.user` file followed by `sddmConfig.config`. Both `parseIni` and `parseThemeConfig` are exported.

The GitHub loader uses recursive Git trees and raw blobs. It supports an explicit `ref`, `subdirectory`, `AbortSignal`, and optional caller-supplied API token. Anonymous calls are subject to GitHub's API rate limit. ZIP imports support up to 4,096 files and 128 MiB of compressed or expanded data. [GitHub Git Trees API](https://docs.github.com/en/rest/git/trees#get-a-tree)

The runtime includes Qt Quick, Quick Controls, Layouts, Shapes, and Effects, plus SVG image support. It provides mock SDDM context properties, upstream pure-QML `SddmComponents`, and shims for Plasma `Button`, `TextField`, `Label`, `Theme`, `Units`, and `IconItem`. Themes that import other native KDE or Qt plugins, such as Qt Multimedia or Qt Virtual Keyboard, need those dependencies in a custom runtime build or changes to their QML. Login and power operations are simulated. [SDDM's theming documentation](https://github.com/sddm/sddm/wiki/Theming)

## License

The project is GPL-3.0-only. The Qt WebAssembly platform plugin is available under GPL-3.0-only or a Qt commercial license. Bundled SDDM QML components retain their original MIT notices. [Qt 6.8.3 sources](https://download.qt.io/archive/qt/6.8/6.8.3/single/) · [SDDM sources](https://github.com/sddm/sddm)
