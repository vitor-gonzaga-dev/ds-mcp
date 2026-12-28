import { readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";

const ASSET_TYPES: Record<string, string> = {
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

function inside(root: string, file: string): boolean {
  const rel = relative(root, file);
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

export function libraryFile(libraryRoot: string, file: string): string {
  const root = realpathSync(libraryRoot);
  const actual = realpathSync(file);
  if (!inside(root, actual) || !statSync(actual).isFile()) {
    throw new Error("O arquivo pedido está fora da biblioteca.");
  }
  return actual;
}

function cssFile(root: string, file: string): string {
  const actual = libraryFile(root, file);
  const rel = relative(root, actual).split(sep).join("/");
  if (rel !== "ds.css" && !(rel.startsWith("src/") && extname(actual) === ".css")) {
    throw new Error("Só é permitido ler o CSS da biblioteca.");
  }
  return actual;
}

// Percorre o CSS sem tratar comentários e textos como regras.
function scan(css: string, onAt: (index: number) => { end: number; text: string } | null): string {
  let out = "";
  let i = 0;
  while (i < css.length) {
    if (css.startsWith("/*", i)) {
      const end = css.indexOf("*/", i + 2);
      const stop = end < 0 ? css.length : end + 2;
      out += css.slice(i, stop);
      i = stop;
      continue;
    }
    const char = css[i]!;
    if (char === '"' || char === "'") {
      const end = stringEnd(css, i);
      out += css.slice(i, end);
      i = end;
      continue;
    }
    if (char === "\\") {
      out += css.slice(i, i + 2);
      i += 2;
      continue;
    }
    const found = onAt(i);
    if (found) {
      out += found.text;
      i = found.end;
      continue;
    }
    out += char;
    i++;
  }
  return out;
}

function stringEnd(css: string, start: number): number {
  const quote = css[start];
  let i = start + 1;
  while (i < css.length) {
    if (css[i] === "\\") {
      i += 2;
      continue;
    }
    if (css[i] === quote) return i + 1;
    i++;
  }
  return css.length;
}

function statementEnd(css: string, start: number): number {
  let i = start;
  while (i < css.length) {
    if (css.startsWith("/*", i)) {
      const end = css.indexOf("*/", i + 2);
      i = end < 0 ? css.length : end + 2;
      continue;
    }
    if (css[i] === '"' || css[i] === "'") {
      i = stringEnd(css, i);
      continue;
    }
    if (css[i] === ";") return i + 1;
    i++;
  }
  return css.length;
}

function localPath(root: string, from: string, target: string): string {
  if (
    !target ||
    /^[a-z][a-z0-9+.-]*:/i.test(target) ||
    target.startsWith("/") ||
    target.includes("\\") ||
    target.includes("\0")
  ) {
    throw new Error(`Importação fora da biblioteca: ${target}`);
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(target);
  } catch {
    throw new Error(`Caminho de importação inválido: ${target}`);
  }
  if (decoded.includes("\0") || decoded.includes("\\") || decoded.startsWith("/")) {
    throw new Error(`Caminho de importação inválido: ${target}`);
  }
  const file = resolve(dirname(from), decoded);
  if (!inside(root, file)) {
    throw new Error(`Importação fora da biblioteca: ${target}`);
  }
  return file;
}

function wrapCondition(content: string, condition: string): string {
  let rest = condition.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
  const wrappers: string[] = [];

  const layer = rest.match(/^layer(?:\(\s*([^()]*)\s*\))?(?=\s|$)/i);
  if (layer) {
    wrappers.push(layer[1] ? `@layer ${layer[1]}` : "@layer");
    rest = rest.slice(layer[0].length).trim();
  }

  if (/^supports\s*\(/i.test(rest)) {
    const open = rest.indexOf("(");
    let depth = 0;
    let end = -1;
    for (let i = open; i < rest.length; i++) {
      if (rest[i] === "(") depth++;
      if (rest[i] === ")") {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }
    if (end < 0) throw new Error("Condição de importação CSS inválida.");
    wrappers.push(`@supports ${rest.slice(open, end + 1)}`);
    rest = rest.slice(end + 1).trim();
  }

  if (rest) {
    if (/[{}<>;]/.test(rest)) throw new Error("Condição de importação CSS inválida.");
    wrappers.push(`@media ${rest}`);
  }
  for (const wrapper of wrappers.reverse()) {
    content = `${wrapper} {\n${content}\n}`;
  }
  return content;
}

export function bundleLibraryCss(libraryRoot: string): string {
  const root = realpathSync(libraryRoot);

  function load(file: string, stack: string[]): string {
    const actual = cssFile(root, file);
    if (stack.includes(actual)) {
      throw new Error("Importação circular no CSS da biblioteca.");
    }
    const css = readFileSync(actual, "utf8").replace(/^\uFEFF/, "");
    return scan(css, (i) => {
      if (/^@import(?![\w-])/i.test(css.slice(i, i + 8))) {
        const end = statementEnd(css, i + 7);
        const body = css.slice(i + 7, css[end - 1] === ";" ? end - 1 : end).trim();
        const match = body.match(
          /^(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^'")\s]+))\s*\)|"([^"]*)"|'([^']*)')\s*([\s\S]*)$/i,
        );
        if (!match) throw new Error("Importação CSS inválida.");
        const target = match[1] ?? match[2] ?? match[3] ?? match[4] ?? match[5] ?? "";
        const imported = load(localPath(root, actual, target), [...stack, actual]);
        return { end, text: wrapCondition(imported, match[6] ?? "") };
      }

      if (/^@charset(?![\w-])/i.test(css.slice(i, i + 8))) {
        return { end: statementEnd(css, i + 8), text: "" };
      }

      if (
        /^url\(/i.test(css.slice(i, i + 4)) &&
        (i === 0 || !/[\w-]/.test(css[i - 1]!))
      ) {
        let end = i + 4;
        while (end < css.length && css[end] !== ")") {
          if (css[end] === '"' || css[end] === "'") end = stringEnd(css, end);
          else end++;
        }
        if (end >= css.length) throw new Error("URL inválida no CSS da biblioteca.");
        const raw = css.slice(i + 4, end).trim();
        const target =
          (raw.startsWith('"') && raw.endsWith('"')) ||
          (raw.startsWith("'") && raw.endsWith("'"))
            ? raw.slice(1, -1)
            : raw;
        if (target.startsWith("#")) return { end: end + 1, text: css.slice(i, end + 1) };
        if (/^data:/i.test(target)) return { end: end + 1, text: css.slice(i, end + 1) };

        const asset = libraryFile(root, localPath(root, actual, target.split(/[?#]/)[0] ?? ""));
        const rel = relative(root, asset).split(sep).join("/");
        const type = ASSET_TYPES[extname(asset).toLowerCase()];
        if (!rel.startsWith("src/") || !type) {
          throw new Error(`Recurso não permitido no CSS da biblioteca: ${target}`);
        }
        const data = readFileSync(asset).toString("base64");
        return { end: end + 1, text: `url("data:${type};base64,${data}")` };
      }
      return null;
    });
  }

  return load(join(root, "ds.css"), []);
}
