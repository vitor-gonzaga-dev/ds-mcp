import type { LoadedCatalog } from "../types.js";

export const CATEGORIES = [
  "acao",
  "formulario",
  "feedback",
  "navegacao",
  "sobreposicao",
  "dados",
  "grafico",
  "layout",
] as const;

export function listarComponentes(
  catalog: LoadedCatalog,
  categoria?: string,
) {
  if (categoria !== undefined && categoria !== "") {
    if (!CATEGORIES.includes(categoria as (typeof CATEGORIES)[number])) {
      throw new Error(
        `Categoria desconhecida: ${categoria}. Use uma destas: ${CATEGORIES.join(", ")}.`,
      );
    }
  }

  const items = catalog.components
    .filter((item) => !categoria || item.category === categoria)
    .map((item) => ({
      id: item.id,
      name: item.name,
      shortDescription: item.shortDescription,
      category: item.category,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  return {
    libraryVersion: catalog.libraryVersion,
    catalogOrigin: catalog.catalogOrigin,
    items,
  };
}
