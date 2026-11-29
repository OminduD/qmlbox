import * as path from "node:path";
import { syncWasmFiles } from "./wasmAssets";

const args = process.argv.slice(2);
const command = args[0];

if (command === "--help" || command === "-h") {
  console.log(`Usage: qmlbox [copy-wasm] [target-dir]

Copy qtloader.js, qml_engine.js, and qml_engine.wasm to a public static directory.
Defaults to "public/qml-runtime".`);
} else {
  const dirArg = command === "copy-wasm" || command === "init" ? args[1] : command;
  const targetDir = path.resolve(process.cwd(), dirArg || path.join("public", "qml-runtime"));
  const copied = syncWasmFiles(targetDir);
  if (copied.length) {
    console.log(`Copied ${copied.join(", ")} to ${targetDir}`);
  } else {
    console.log(`Qt WebAssembly runtime already up to date in ${targetDir}`);
  }
}
