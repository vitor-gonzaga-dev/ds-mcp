import { assemblePart, buildInstall, publicExample } from "../catalog.js";
import { frameworkNotes } from "../framework-notes.js";
import { foundationPointer, matchFoundationQuery } from "../foundations.js";
import { suggestComponents } from "../suggest.js";
import type { LoadedCatalog } from "../types.js";

export interface ToolFailure {
  isError: true;
  text: string;
  payload: Record<string, unknown>;
}

export function obterComponente(catalog: LoadedCatalog, nome: string) {
  if (!nome.trim()) {
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      consulta: nome,
      erro: "O nome está vazio.",
    };
    return { isError: true as const, text: "O nome está vazio.", payload };
  }

  const foundation = matchFoundationQuery(catalog, nome);
  if (foundation) {
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      ...foundationPointer(nome, foundation.id),
    };
    return { isError: true as const, text: String(payload.erro), payload };
  }

  const suggestion = suggestComponents(catalog.components, nome);
  const exact = suggestion.exact;

  if (exact.length > 1) {
    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      consulta: nome,
      ambiguo: true,
      opcoes: exact.map((hit) => ({
        id: hit.component.id,
        name: hit.component.name,
        resolvidoPor: hit.resolvedBy,
        ...(hit.part ? { parte: hit.part.id } : {}),
      })),
    };
    return {
      isError: false as const,
      text: JSON.stringify(payload),
      payload,
    };
  }

  if (exact.length === 1) {
    const hit = exact[0];
    const component = hit.component;
    const examples = component.examples.map(publicExample);
    if (hit.part) {
      const index = examples.findIndex((item) => item.id === hit.part?.exampleId);
      if (index > 0) {
        const [first] = examples.splice(index, 1);
        examples.unshift(first);
      }
    }

    const payload = {
      libraryVersion: catalog.libraryVersion,
      catalogOrigin: catalog.catalogOrigin,
      consulta: nome,
      id: component.id,
      resolvidoPor: hit.resolvedBy,
      ...(hit.part ? { parte: hit.part.id } : {}),
      name: component.name,
      shortDescription: hit.part?.shortDescription ?? component.shortDescription,
      description: component.description,
      category: component.category,
      previewPages: component.previewPages,
      synonyms: component.synonyms,
      whenToUse: component.whenToUse,
      whenNotToUse: component.whenNotToUse,
      parts: (component.parts ?? []).map((part) => assemblePart(component, part.id)),
      examples,
      classes: component.classes,
      attributes: component.attributes,
      cssProperties: component.cssProperties,
      variants: component.variants ?? [],
      sizes: component.sizes ?? [],
      states: component.states ?? [],
      accessibility: component.accessibility,
      javascript: component.javascript,
      related: component.related,
      dependsOn: component.dependsOn,
      install: buildInstall(catalog, component),
      frameworkNotes,
    };
    return { isError: false as const, text: JSON.stringify(payload), payload };
  }

  const suggestions = suggestion.items.slice(0, 3);
  const text =
    suggestions.length > 0
      ? `O componente "${nome}" não existe. Sugestões: ${suggestions
          .map((item) => item.name)
          .join(", ")}.`
      : `O componente "${nome}" não existe. Use listar_componentes.`;
  const payload = {
    libraryVersion: catalog.libraryVersion,
    catalogOrigin: catalog.catalogOrigin,
    consulta: nome,
    erro: text,
    sugestoes: suggestions,
  };
  return { isError: true as const, text, payload };
}

