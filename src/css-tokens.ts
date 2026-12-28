import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { LoadedCatalog } from "./types.js";

export const THEME_TOKEN_NAMES = [
  "--ds-color-primary",
  "--ds-color-primary-hover",
  "--ds-color-bg",
  "--ds-color-surface",
  "--ds-color-text",
  "--ds-color-text-muted",
  "--ds-color-border",
  "--ds-color-border-strong",
  "--ds-color-link",
  "--ds-color-link-hover",
  "--ds-color-focus",
  "--ds-button-primary-bg",
  "--ds-button-primary-fg",
  "--ds-chart-1",
  "--ds-chart-2",
  "--ds-chart-3",
  "--ds-chart-4",
  "--ds-chart-5",
  "--ds-chart-6",
] as const;

export function parseDeclarations(css: string): Map<string, string> {
  const map = new Map<string, string>();
  const cleaned = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const re = /(--ds-[a-z0-9-]+)\s*:\s*([^;]+);/gs;
  let match: RegExpExecArray | null;
  while ((match = re.exec(cleaned))) {
    if (!map.has(match[1])) {
      map.set(match[1], match[2].trim().replace(/\s+/g, " "));
    }
  }
  return map;
}

export function resolveValue(
  name: string,
  declared: Map<string, string>,
  seen = new Set<string>(),
): string {
  const raw = declared.get(name);
  if (!raw) return "";
  if (seen.has(name)) return raw;
  seen.add(name);
  const varMatch = raw.match(/^var\(\s*(--ds-[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/);
  if (!varMatch) return raw;
  const next = resolveValue(varMatch[1], declared, seen);
  return next || varMatch[2]?.trim() || raw;
}

function readCssIfPresent(path: string): string {
  if (!existsSync(path)) return "";
  return readFileSync(path, "utf8");
}

export function brandCssFiles(catalog: LoadedCatalog): string[] {
  return [
    "src/tokens/primitives.css",
    "src/tokens/fonts.css",
    "src/tokens/motion.css",
    catalog.themes.fallback.cssFile,
    ...catalog.themes.brands.map((brand) => brand.cssFile),
  ];
}

export function loadDeclaredTokens(
  catalog: LoadedCatalog,
  marca?: string,
): { marca: string | null; declared: Map<string, string> } {
  const declared = new Map<string, string>();
  const baseFiles = [
    "src/tokens/primitives.css",
    "src/tokens/fonts.css",
    "src/tokens/motion.css",
    catalog.themes.fallback.cssFile,
  ];
  for (const file of baseFiles) {
    const parsed = parseDeclarations(readCssIfPresent(join(catalog.libraryRoot, file)));
    for (const [key, value] of parsed) declared.set(key, value);
  }

  if (!marca || marca === catalog.themes.fallback.id || marca === "fallback") {
    return { marca: null, declared };
  }

  const brand = catalog.themes.brands.find((item) => item.id === marca);
  if (!brand) {
    return { marca, declared };
  }
  const overlay = parseDeclarations(
    readCssIfPresent(join(catalog.libraryRoot, brand.cssFile)),
  );
  for (const [key, value] of overlay) declared.set(key, value);
  return { marca: brand.id, declared };
}

export function tokenEntry(name: string, declared: Map<string, string>) {
  return {
    name,
    declared: declared.get(name) ?? null,
    resolved: declared.has(name) ? resolveValue(name, declared) : null,
  };
}

export function knownBrands(catalog: LoadedCatalog): string[] {
  return [catalog.themes.fallback.id, ...catalog.themes.brands.map((brand) => brand.id)];
}
