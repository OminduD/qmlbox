import fs from "node:fs";
import path from "node:path";

const shimRoot = path.resolve(new URL("../cpp/shims/", import.meta.url).pathname);

function collectShimFiles(dir, prefix = "") {
  const entries = [];
  for (const dirent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const relPath = prefix ? `${prefix}/${dirent.name}` : dirent.name;
    const fullPath = path.join(dir, dirent.name);
    if (dirent.isDirectory()) {
      entries.push(...collectShimFiles(fullPath, relPath));
    } else if (dirent.isFile() && (dirent.name === "qmldir" || dirent.name.endsWith(".qml"))) {
      entries.push([relPath, fs.readFileSync(fullPath, "utf8")]);
    }
  }
  return entries;
}

const entries = collectShimFiles(shimRoot);
const out = `// Generated from cpp/shims/ by scripts/sync-shims.mjs — do not edit by hand.
export const FALLBACK_QML_SHIMS: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(entries), null, 2)};
`;

fs.writeFileSync(new URL("../src/qmlShims.ts", import.meta.url), out);
console.log(`Generated src/qmlShims.ts (${entries.length} files).`);
