import { open, stat } from "node:fs/promises";

const directory = new URL("../wasm/", import.meta.url);
const filenames = ["qtloader.js", "qml_engine.js", "qml_engine.wasm"];

try {
  for (const name of filenames) {
    if (!(await stat(new URL(name, directory))).size) throw new Error(`${name} is empty.`);
  }
  const handle = await open(new URL("qml_engine.wasm", directory));
  try {
    const header = Buffer.alloc(8);
    await handle.read(header, 0, header.length, 0);
    if (!header.equals(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))) {
      throw new Error("qml_engine.wasm has an invalid WebAssembly header.");
    }
  } finally {
    await handle.close();
  }
} catch (error) {
  console.error("Build the Qt runtime before packaging. See README.md for the build commands.");
  console.error(error.message);
  process.exitCode = 1;
}
