import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { normalizeName } from "./normalize.js";
import type { FoundationRecord, LoadedCatalog } from "./types.js";

export const FOUNDATIONS_MISSING =
  "A biblioteca resolvida não tem catalog/foundations/.";

const FALLBACK_ALIASES: Record<string, string[]> = {
  cores: ["cor", "cores", "color", "colors"],
  tipografia: ["tipografia", "typography", "tipo"],
  espaco: ["espaco", "espaço", "raio", "spacing", "radius"],
  foco: ["foco", "focus"],
  motion: ["motion", "movimento"],
  contraste: ["contraste", "contrast"],
};

export function loadFoundations(
  catalog: LoadedCatalog,
): { ok: true; items: FoundationRecord[] } | { ok: false; erro: string } {
  const dir = join(catalog.libraryRoot, "catalog", "foundations");
  if (!existsSync(dir)) {
    return { ok: false, erro: FOUNDATIONS_MISSING };
  }

  const items = readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")) as FoundationRecord);

  return { ok: true, items };
}

function labelsOf(record: FoundationRecord): string[] {
  return [
    record.id,
    record.name,
    ...(record.synonyms?.pt ?? []),
    ...(record.synonyms?.en ?? []),
  ];
}

export function findFoundation(
  items: FoundationRecord[],
  assunto: string,
): FoundationRecord | null {
  const normalized = normalizeName(assunto);
  if (!normalized) return null;

  const exact = items.find((item) =>
    labelsOf(item).some((label) => normalizeName(label) === normalized),
  );
  if (exact) return exact;

  for (const item of items) {
    const aliases = FALLBACK_ALIASES[item.id] ?? [];
    if (aliases.some((alias) => normalizeName(alias) === normalized)) {
      return item;
    }
  }
  return null;
}

export function looksLikeFoundationQuery(query: string): boolean {
  const normalized = normalizeName(query);
  if (!normalized) return false;
  return Object.values(FALLBACK_ALIASES).some((aliases) =>
    aliases.some((alias) => normalizeName(alias) === normalized),
  );
}

export function matchFoundationQuery(
  catalog: LoadedCatalog,
  query: string,
): { id: string; name: string } | null {
  const loaded = loadFoundations(catalog);
  if (loaded.ok) {
    const hit = findFoundation(loaded.items, query);
    if (hit) return { id: hit.id, name: hit.name };
  }
  if (looksLikeFoundationQuery(query)) {
    const normalized = normalizeName(query);
    const aliasId =
      Object.entries(FALLBACK_ALIASES).find(([, aliases]) =>
        aliases.some((alias) => normalizeName(alias) === normalized),
      )?.[0] ?? normalized;
    return { id: aliasId, name: aliasId };
  }
  return null;
}

export function foundationPointer(query: string, assunto: string) {
  return {
    consulta: query,
    fundacao: true as const,
    tool: "obter_fundacao",
    assunto,
    erro: `"${query}" é um assunto de fundação, não um componente. Chame obter_fundacao com assunto "${assunto}".`,
  };
}
