import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { suggestComponents } from "../src/suggest.js";
import type { ComponentRecord } from "../src/types.js";

function component(partial: Pick<ComponentRecord, "id" | "name" | "shortDescription" | "description" | "whenToUse">): ComponentRecord {
  return {
    cssFile: `src/components/${partial.id}.css`,
    category: "formulario",
    previewPages: [],
    synonyms: { pt: [], en: [] },
    whenNotToUse: [],
    examples: [],
    fragments: {},
    classes: [],
    attributes: [],
    cssProperties: [],
    accessibility: "",
    javascript: { libraryProvidesJs: false, appMustHandle: [] },
    related: [],
    dependsOn: [],
    ...partial,
  };
}

const catalog = [
  component({
    id: "select",
    name: "Select",
    shortDescription: "Campo de seleção.",
    description: "Lista de opções para a seleção do valor.",
    whenToUse: ["Quando a seleção vem de uma lista fechada."],
  }),
  component({
    id: "toast",
    name: "Toast",
    shortDescription: "Aviso curto no canto.",
    description: "Aviso que some sozinho.",
    whenToUse: ["Quando o aviso some sozinho."],
  }),
];

describe("caminho de frase", () => {
  it("não encontra ação dentro de seleção", () => {
    const result = suggestComponents(catalog, "ação seleção");
    assert.equal(
      result.items.some((item) => item.id === "select"),
      false,
    );
    assert.equal(result.items.length, 0);
  });

  it("ainda casa palavras inteiras da frase", () => {
    const result = suggestComponents(catalog, "aviso some sozinho");
    assert.equal(result.items[0]?.id, "toast");
    assert.match(result.items[0]?.motivo ?? "", /aviso/);
  });
});
