import { foundationPointer, matchFoundationQuery } from "../foundations.js";
import { suggestComponents } from "../suggest.js";
import type { LoadedCatalog } from "../types.js";

export function sugerirComponente(catalog: LoadedCatalog, consulta: string) {
  const foundation = matchFoundationQuery(catalog, consulta);
  if (foundation) {
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      ...foundationPointer(consulta, foundation.id),
    };
    return { isError: true as const, text: String(payload.erro), payload };
  }

  const result = suggestComponents(catalog.components, consulta);
  if (result.error) {
    return {
      isError: true as const,
      text: result.error,
      payload: {
        libraryVersion: catalog.libraryVersion,
        catalogOrigin: catalog.catalogOrigin,
        consulta,
        erro: result.error,
      },
    };
  }

  const payload = {
    libraryVersion: catalog.libraryVersion,
    catalogOrigin: catalog.catalogOrigin,
    consulta,
    items: result.items.map(({ id, name, motivo, confianca }) => ({
      id,
      name,
      motivo,
      confianca,
    })),
  };
  return { isError: false as const, text: JSON.stringify(payload), payload };
}
