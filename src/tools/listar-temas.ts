import { listThemes } from "../themes.js";
import type { LoadedCatalog } from "../types.js";

export function listarTemas(catalog: LoadedCatalog) {
  return {
    libraryVersion: catalog.libraryVersion,
    catalogOrigin: catalog.catalogOrigin,
    ...listThemes(catalog),
  };
}
