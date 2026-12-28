import type { LoadedCatalog } from "./types.js";
import { loadDeclaredTokens, THEME_TOKEN_NAMES, tokenEntry } from "./css-tokens.js";

export const THEME_TOKENS = THEME_TOKEN_NAMES;

function tokenTable(declared: Map<string, string>) {
  return THEME_TOKENS.map((name) => tokenEntry(name, declared));
}

export function listThemes(catalog: LoadedCatalog) {
  const fallbackTokens = loadDeclaredTokens(catalog).declared;

  const fallback = {
    id: catalog.themes.fallback.id,
    name: catalog.themes.fallback.name,
    attribute: null,
    tokens: tokenTable(fallbackTokens),
  };

  const brands = catalog.themes.brands.map((brand) => {
    const merged = loadDeclaredTokens(catalog, brand.id).declared;
    return {
      id: brand.id,
      name: brand.name,
      attribute: `data-brand="${brand.id}"`,
      approximateColors: brand.approximateColors,
      tokens: tokenTable(merged),
    };
  });

  return {
    apply: catalog.themes.applyExample,
    notes: catalog.themes.notes,
    fallback,
    brands,
  };
}
