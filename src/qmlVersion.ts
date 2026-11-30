import type { QmlVersion } from "./types";

export const SUPPORTED_QML_VERSIONS = ["auto", "6.8", "2.15", "2.12", "2.0"] as const;

const QT_QUICK_2_MODULES = new Set([
  "QtQuick",
  "QtQuick.Window",
  "QtQuick.Controls",
  "QtQuick.Controls.Basic",
  "QtQuick.Dialogs",
  "QtQuick.Particles",
  "QtQuick.VirtualKeyboard",
  "QtQuick.VirtualKeyboard.Settings",
  "QtQuick.VirtualKeyboard.Styles",
  "QtQml",
  "QtQml.Models",
  "QtQml.WorkerScript",
  "QtQuick.Templates",
  "Qt.labs.folderlistmodel",
  "Qt.labs.settings",
]);

const QT_LAYOUT_MODULES = new Set([
  "QtQuick.Layouts",
  "QtQuick.Shapes",
]);

const QT6_ONLY_OR_UNVERSIONED_MODULES = new Set([
  "QtQuick.Effects",
  "QtCore",
]);

const GRAPHICAL_EFFECT_MODULES = new Set([
  "QtGraphicalEffects",
  "Qt5Compat.GraphicalEffects",
]);

const MULTIMEDIA_MODULES = new Set([
  "QtMultimedia",
]);

const IMPORT_LINE = /^(\s*import\s+)([A-Za-z_][\w.]*)(?:\s+(\d+(?:\.\d+)?))?(\s+as\s+[A-Za-z_]\w*)?(\s*;?\s*(?:\/\/.*)?)$/;

function parseTargetVersion(version: QmlVersion): { mode: "auto" } | { mode: "qt6" } | { mode: "qtquick2"; version: string; minor: number } {
  const trimmed = version.trim();
  if (!trimmed || trimmed.toLowerCase() === "auto") return { mode: "auto" };

  if (trimmed === "6" || /^6\.\d+$/.test(trimmed)) return { mode: "qt6" };

  if (trimmed === "5" || /^5\.\d+$/.test(trimmed)) {
    const minor = trimmed === "5" ? 15 : Number(trimmed.split(".")[1]);
    const clamped = Math.max(0, Math.min(15, Number.isFinite(minor) ? minor : 15));
    return { mode: "qtquick2", version: `2.${clamped}`, minor: clamped };
  }

  const qtQuickMatch = /^2\.(\d+)$/.exec(trimmed);
  if (qtQuickMatch) {
    const minor = Number(qtQuickMatch[1]);
    return { mode: "qtquick2", version: trimmed, minor };
  }

  throw new RangeError(`Unsupported QML version "${version}". Use "auto", "6.8", "2.15", "2.12", or "2.0".`);
}

export function normalizeQmlVersion(version?: QmlVersion): QmlVersion {
  if (!version) return "auto";
  const parsed = parseTargetVersion(version);
  if (parsed.mode === "auto") return "auto";
  if (parsed.mode === "qt6") return version.trim() === "6" ? "6" : version.trim();
  return parsed.version;
}

function replaceComponentBlocks(
  source: string,
  componentName: string,
  transformBlock: (header: string, body: string) => string,
): string {
  const pattern = new RegExp(`\\b${componentName}\\s*\\{`, "g");
  let result = "";
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(source)) !== null) {
    const start = match.index;
    const openBrace = start + match[0].length - 1;
    let depth = 0;
    let inString: string | null = null;
    let escaped = false;
    let closeBrace = -1;

    for (let i = openBrace; i < source.length; i++) {
      const ch = source[i]!;
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === "\\") {
          escaped = true;
        } else if (ch === inString) {
          inString = null;
        }
        continue;
      }
      if (ch === "\"" || ch === "'") {
        inString = ch;
      } else if (ch === "{") {
        depth++;
      } else if (ch === "}") {
        depth--;
        if (depth === 0) {
          closeBrace = i;
          break;
        }
      }
    }

    if (closeBrace === -1) break;
    result += source.slice(cursor, start);
    result += transformBlock(match[0], source.slice(openBrace + 1, closeBrace));
    cursor = closeBrace + 1;
    pattern.lastIndex = cursor;
  }

  return cursor === 0 ? source : result + source.slice(cursor);
}

function guardResolvedUrlCalls(source: string): string {
  const token = /\bQt\.resolvedUrl\s*\(/g;
  let result = "";
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = token.exec(source)) !== null) {
    const start = match.index;
    const openParen = start + match[0].length - 1;
    let depth = 0;
    let inString: string | null = null;
    let escaped = false;
    let closeParen = -1;
    let firstComma = -1;

    for (let i = openParen; i < source.length; i++) {
      const ch = source[i]!;
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === inString) inString = null;
        continue;
      }
      if (ch === "\"" || ch === "'") {
        inString = ch;
      } else if (ch === "(") {
        depth++;
      } else if (ch === ")") {
        depth--;
        if (depth === 0) {
          closeParen = i;
          break;
        }
      } else if (ch === "," && depth === 1 && firstComma === -1) {
        firstComma = i;
      }
    }

    if (closeParen === -1) break;
    const argEnd = firstComma !== -1 ? firstComma : closeParen;
    const arg0 = source.slice(openParen + 1, argEnd).trim();
    if (!arg0 || /^["']/.test(arg0) || /\?\?\s*""\s*$/.test(arg0)) {
      result += source.slice(cursor, closeParen + 1);
      cursor = closeParen + 1;
      token.lastIndex = cursor;
      continue;
    }

    result += source.slice(cursor, openParen + 1);
    result += `(${arg0}) ?? ""`;
    result += source.slice(argEnd, closeParen + 1);
    cursor = closeParen + 1;
    token.lastIndex = cursor;
  }

  return cursor === 0 ? source : result + source.slice(cursor);
}

function adaptLegacyQml(source: string, upgradeControls1: boolean): string {
  let out = replaceComponentBlocks(source, "FontLoader", (header, body) => {
    if (/\bsource\s*:/.test(body) || !/\bname\s*:/.test(body)) {
      return `${header}${body}}`;
    }
    const rewritten = body.replace(/\bname\s*:/, "property string name:");
    return `QtObject { readonly property int status: 1;${rewritten}}`;
  });

  out = replaceComponentBlocks(out, "RegExpValidator", (_header, body) => {
    const rewritten = body.replace(/\bregExp\s*:/g, "regularExpression:");
    return `RegularExpressionValidator {${rewritten}}`;
  });

  if (upgradeControls1) {
    out = out.replace(/\bExclusiveGroup\b(?=\s*\{)/g, "ButtonGroup");
  }

  return guardResolvedUrlCalls(out);
}

function injectMissingImports(source: string, versionRewrite: string): string {
  if (
    /\bVirtualKeyboardSettings\s*\./.test(source) &&
    !/^\s*import\s+QtQuick\.VirtualKeyboard\.Settings\b/m.test(source) &&
    !/\bid\s*:\s*VirtualKeyboardSettings\b/.test(source)
  ) {
    const importStmt = versionRewrite
      ? `import QtQuick.VirtualKeyboard.Settings ${versionRewrite}`
      : "import QtQuick.VirtualKeyboard.Settings";
    const lines = source.split(/\r?\n/);
    let lastImportIdx = -1;
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*import\s+/.test(lines[i]!)) lastImportIdx = i;
    }
    if (lastImportIdx >= 0) {
      lines[lastImportIdx] = `${lines[lastImportIdx]}; ${importStmt}`;
      return lines.join("\n");
    }
    return `${importStmt}\n${source}`;
  }
  return source;
}

export function transformQmlImports(source: string, version: QmlVersion): string {
  const target = parseTargetVersion(version);
  let usesControls1 = false;

  const rewritten = source
    .split(/\r?\n/)
    .map((line) => {
      const match = IMPORT_LINE.exec(line);
      if (!match) return line;

      const [, prefix, moduleName, currentVersion, alias = "", suffix = ""] = match;
      if (!prefix || !moduleName) return line;
      if (moduleName === "QtQuick.Controls" && currentVersion?.startsWith("1.")) {
        usesControls1 = true;
      }

      if (target.mode === "auto") {
        if (moduleName === "QtQuick.Controls" && currentVersion?.startsWith("1.")) {
          return `${prefix}QtQuick.Controls 2.15${alias}${suffix}`;
        }
        if (moduleName === "QtQuick" && currentVersion?.startsWith("1.")) {
          return `${prefix}QtQuick 2.0${alias}${suffix}`;
        }
        return line;
      }

      if (target.mode === "qt6") {
        if (GRAPHICAL_EFFECT_MODULES.has(moduleName)) {
          return `${prefix}Qt5Compat.GraphicalEffects${alias}${suffix}`;
        }
        if (
          QT_QUICK_2_MODULES.has(moduleName) ||
          QT_LAYOUT_MODULES.has(moduleName) ||
          QT6_ONLY_OR_UNVERSIONED_MODULES.has(moduleName) ||
          MULTIMEDIA_MODULES.has(moduleName)
        ) {
          return `${prefix}${moduleName}${alias}${suffix}`;
        }
        return line;
      }

      if (QT_QUICK_2_MODULES.has(moduleName)) {
        return `${prefix}${moduleName} ${target.version}${alias}${suffix}`;
      }
      if (QT_LAYOUT_MODULES.has(moduleName)) {
        const layoutMinor = Math.min(target.minor, 15);
        return `${prefix}${moduleName} 1.${layoutMinor}${alias}${suffix}`;
      }
      if (GRAPHICAL_EFFECT_MODULES.has(moduleName)) {
        const effectMinor = target.minor >= 15 ? "1.15" : "1.0";
        return `${prefix}${moduleName} ${effectMinor}${alias}${suffix}`;
      }
      if (MULTIMEDIA_MODULES.has(moduleName)) {
        const mediaVersion = target.minor >= 15 ? "5.15" : target.minor >= 12 ? "5.12" : "5.0";
        return `${prefix}${moduleName} ${mediaVersion}${alias}${suffix}`;
      }
      return line;
    })
    .join("\n");

  const legacyAdapted = adaptLegacyQml(rewritten, usesControls1 || target.mode === "qt6");
  return injectMissingImports(legacyAdapted, target.mode === "qtquick2" ? target.version : "");
}
