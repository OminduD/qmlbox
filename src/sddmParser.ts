import { normalizePath } from "./loaders";
import type { ThemeFiles } from "./types";

type IniSection = Record<string, string>;
export type IniFile = Record<string, IniSection>;

const decoder = new TextDecoder();

export function parseIni(source: string): IniFile {
  const sections = Object.create(null) as IniFile;
  let section = sections[""] = Object.create(null) as IniSection;

  for (const rawLine of source.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;

    const header = /^\[([^\]]+)\]\s*(?:[;#].*)?$/.exec(line);
    if (header) {
      const name = header[1]!.trim();
      section = sections[name] ??= Object.create(null) as IniSection;
      continue;
    }

    const delimiter = line.indexOf("=");
    if (delimiter < 1) continue;
    const key = line.slice(0, delimiter).trim();
    const value = line.slice(delimiter + 1).trim();
    const quoted = /^(["'])(.*)\1\s*(?:[;#].*)?$/.exec(value);
    section[key] = quoted
      ? quoted[2]!.replace(/\\([nrt\\'"])/g, (_, character: string) =>
          ({ n: "\n", r: "\r", t: "\t" })[character] ?? character)
      : value;
  }
  return sections;
}

export function parseThemeConfig(source: string): Record<string, string> {
  const ini = parseIni(source);
  const config = Object.assign(Object.create(null) as IniSection, ini[""]);
  for (const [group, values] of Object.entries(ini)) {
    if (!group) continue;
    if (group.toLowerCase() === "general") Object.assign(config, values);
    else for (const [key, value] of Object.entries(values)) config[`${group}/${key}`] = value;
  }
  return config;
}

function parseMetadata(source: string): { mainScript?: string; configFile?: string } {
  const sections = parseIni(source);
  const properties = Object.assign(
    Object.create(null),
    sections[""],
    ...Object.entries(sections)
      .filter(([group]) => group.toLowerCase() === "sddmgreetertheme")
      .map(([, values]) => values),
  ) as IniSection;
  const keys = Object.fromEntries(
    Object.entries(properties).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return { mainScript: keys["mainscript"], configFile: keys["configfile"] };
}

function readText(files: ThemeFiles, path: string): string {
  const file = files[path];
  return typeof file === "string" ? file : file ? decoder.decode(file) : "";
}

function directory(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

export function resolveTheme(files: ThemeFiles, entryFile?: string): {
  entryFile: string;
  root: string;
  config: Record<string, string>;
  isSddmTheme: boolean;
} {
  const paths = Object.keys(files);
  const qmlFiles = paths.filter((path) => /\.qml$/i.test(path));
  const metadataPaths = paths.filter((path) => path.split("/").at(-1) === "metadata.desktop");
  let metadataPath: string | undefined;
  let entry = entryFile === undefined ? undefined : normalizePath(entryFile);
  if (entry !== undefined) {
    metadataPath = metadataPaths
      .filter((path) => entry!.startsWith(directory(path)))
      .sort((a, b) => b.length - a.length)[0];
  } else if (Object.hasOwn(files, "metadata.desktop")) {
    metadataPath = "metadata.desktop";
  } else if (Object.hasOwn(files, "Main.qml") || Object.hasOwn(files, "main.qml")) {
    entry = Object.hasOwn(files, "Main.qml") ? "Main.qml" : "main.qml";
  } else if (metadataPaths.length === 1) {
    metadataPath = metadataPaths[0];
  } else if (metadataPaths.length > 1) {
    throw new Error("This input contains several themes. Select one theme folder or specify the entry file.");
  }

  const metadata = metadataPath ? parseMetadata(readText(files, metadataPath)) : {};
  const metadataRoot = metadataPath ? directory(metadataPath) : "";
  if (!entry && metadata.mainScript) entry = metadataRoot + normalizePath(metadata.mainScript);
  if (!entry) {
    const candidates = qmlFiles.filter((path) => path.startsWith(metadataRoot));
    const mainFiles = candidates.filter((path) => path.split("/").at(-1)?.toLowerCase() === "main.qml");
    entry = mainFiles.find((path) => directory(path) === metadataRoot) ??
      (mainFiles.length === 1 ? mainFiles[0] : undefined) ??
      (candidates.length === 1 ? candidates[0] : undefined);
  }

  if (!entry) throw new Error("Could not select a QML entry file. Include Main.qml or specify the entry file.");
  if (!Object.hasOwn(files, entry) || !/\.qml$/i.test(entry)) {
    throw new Error(`QML entry file "${entry}" was not found.`);
  }

  const root = metadataPath ? metadataRoot : directory(entry);
  const declaredConfigPath = root + normalizePath(metadata.configFile || "theme.conf");
  const configPath = Object.hasOwn(files, declaredConfigPath)
    ? declaredConfigPath
    : Object.hasOwn(files, `${root}theme.conf`)
      ? `${root}theme.conf`
      : paths.filter((path) => path.startsWith(root) && /\.conf$/i.test(path)).sort()[0] ?? declaredConfigPath;
  const config = Object.assign(
    parseThemeConfig(readText(files, configPath)),
    parseThemeConfig(readText(files, `${configPath}.user`)),
  );
  const hasSddmQmlImport = qmlFiles.some(
    (path) => path.startsWith(root) && /\bimport\s+SddmComponents\b/.test(readText(files, path)),
  );
  const isSddmTheme = Boolean(
    metadataPath ||
    Object.hasOwn(files, configPath) ||
    Object.keys(config).length > 0 ||
    hasSddmQmlImport,
  );
  return { entryFile: entry, root, config, isSddmTheme };
}
