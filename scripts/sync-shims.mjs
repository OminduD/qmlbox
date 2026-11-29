import fs from "node:fs";
import path from "node:path";

const shimRoot = new URL("../cpp/shims/", import.meta.url);
const modules = [
  "QtMultimedia",
  "Qt5Compat/GraphicalEffects",
  "QtGraphicalEffects",
  "QtQuick/VirtualKeyboard",
  "QtQuick/VirtualKeyboard/Settings",
];

const entries = [];
for (const mod of modules) {
  const dir = new URL(`${mod}/`, shimRoot);
  for (const name of fs.readdirSync(dir).sort()) {
    const filePath = path.join(dir.pathname, name);
    if (!fs.statSync(filePath).isFile()) continue;
    const content = fs.readFileSync(filePath, "utf8");
    entries.push([`${mod}/${name}`, content]);
  }
}

const out = `// Generated from cpp/shims/ by scripts/sync-shims.mjs — do not edit by hand.
export const FALLBACK_QML_SHIMS: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries(entries), null, 2)};
`;

fs.writeFileSync(new URL("../src/qmlShims.ts", import.meta.url), out);
console.log(`Generated src/qmlShims.ts (${entries.length} files).`);
