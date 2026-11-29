import * as fs from "node:fs";
import { defineConfig } from "tsup";

const pkg = JSON.parse(fs.readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig([
  {
    entry: ["src/index.ts"],
    format: ["esm", "cjs"],
    platform: "browser",
    splitting: false,
    dts: true,
    clean: false,
    define: {
      __QMLBOX_VERSION__: JSON.stringify(pkg.version),
    },
  },
  {
    entry: ["src/vite.ts", "src/next.ts"],
    format: ["esm", "cjs"],
    platform: "node",
    splitting: false,
    dts: true,
    clean: false,
    shims: true,
  },
  {
    entry: ["src/cli.ts"],
    format: ["esm"],
    platform: "node",
    splitting: false,
    dts: false,
    clean: false,
    shims: true,
    banner: {
      js: "#!/usr/bin/env node",
    },
  },
]);
