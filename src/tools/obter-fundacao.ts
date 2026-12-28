import { knownBrands, loadDeclaredTokens, tokenEntry } from "../css-tokens.js";
import {
  findFoundation,
  loadFoundations,
} from "../foundations.js";
import { frameworkNotes } from "../framework-notes.js";
import type { LoadedCatalog } from "../types.js";

export function obterFundacao(
  catalog: LoadedCatalog,
  assunto?: string,
  marca?: string,
) {
  const loaded = loadFoundations(catalog);
  if (!loaded.ok) {
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      erro: loaded.erro,
    };
    return { isError: true as const, payload };
  }

  const brands = knownBrands(catalog);
  if (marca !== undefined && marca !== "") {
    if (!brands.includes(marca)) {
      const payload = {
        libraryVersion: catalog.libraryVersion,
        catalogOrigin: catalog.catalogOrigin,
        marca,
        erro: `A marca "${marca}" não existe. Use uma destas: ${brands.join(", ")}.`,
        opcoes: brands,
      };
      return { isError: true as const, payload };
    }
  }

  if (assunto === undefined || assunto.trim() === "") {
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      assuntos: loaded.items.map((item) => ({
        id: item.id,
        name: item.name,
        shortDescription: item.shortDescription,
      })),
    };
    return { isError: false as const, payload };
  }

  const record = findFoundation(loaded.items, assunto);
  if (!record) {
    const opcoes = loaded.items.map((item) => item.id);
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      assunto,
      erro: `O assunto "${assunto}" não existe. Use um destes: ${opcoes.join(", ")}.`,
      opcoes,
    };
    return { isError: true as const, payload };
  }

  const requestedMarca = marca && marca !== "" ? marca : undefined;
  const tokens = loadDeclaredTokens(catalog, requestedMarca);
  const payload = {
    libraryVersion: catalog.libraryVersion,
    catalogOrigin: catalog.catalogOrigin,
    assunto,
    id: record.id,
    name: record.name,
    shortDescription: record.shortDescription,
    synonyms: record.synonyms,
    previewPage: record.previewPage,
    marca: tokens.marca ?? catalog.themes.fallback.id,
    guidelines: record.guidelines ?? [],
    tokenGroups: (record.tokenGroups ?? []).map((group) => ({
      id: group.id,
      name: group.name,
      description: group.description,
      tokens: (group.tokens ?? []).map((name) => tokenEntry(name, tokens.declared)),
    })),
    classes: record.classes ?? [],
    examples: record.examples ?? [],
    ...((record.examples ?? []).length > 0 ? { frameworkNotes } : {}),
  };
  return { isError: false as const, payload };
}
